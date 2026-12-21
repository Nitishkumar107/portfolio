"""Lab demo: a self-healing UI test agent.

A checkout test written for Release 1.0 of a sample shop runs in headless Chrome against any
release. When a step's selector no longer finds a unique visible element, the agent heals it:

1. code snapshots the visible, relevant elements of the page,
2. the model picks the element the step *meant* (from the step's intent), or says none fits,
3. code builds a stable selector for that element and verifies it (unique, visible, right kind),
4. the step is retried with the new selector, and the test file gets a patch.

Assertions are never healed: if the element is found but its text is wrong, that's reported as a
likely product bug. The browser is sealed: every request is answered from memory and anything that
isn't the sample shop is aborted.
"""

from __future__ import annotations

import asyncio
import base64
import difflib
import hashlib
import json
import re
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

import yaml

from .config import ROOT

BASE = ROOT / "lab_testagent"
ORIGIN = "https://shop.example"
SUITE_FILE = "checkout.test.yaml"
STEP_TIMEOUT_MS = 2000  # clicks and typing
FIND_TIMEOUT_MS = 800  # waiting for a selector to appear (the sample app renders instantly)
MAX_RUNS = 2  # concurrent browser runs
MEMORY_TTL_S = 24 * 3600  # heal memory: same page + same step -> same decision

VERSIONS = {
    "v1": {"label": "Release 1.0", "about": "The release the test was written for."},
    "v2": {"label": "Release 2.0", "about": "A redesign: every id, label and button text changed. Same behaviour."},
    "v3": {"label": "Release 2.1", "about": "The redesign plus a real bug somewhere in checkout."},
}

Llm = Callable[[str, dict], Awaitable[str]]  # (prompt, json schema) -> JSON text


def app_html(version: str) -> str:
    if version == "v1":
        return (BASE / "app_v1.html").read_text(encoding="utf-8")
    html = (BASE / "app_v2.html").read_text(encoding="utf-8")
    if version == "v3":
        html = html.replace("const QTY_BUG = false;", "const QTY_BUG = true;").replace("Release 2.0", "Release 2.1")
    return html


def suite_text() -> str:
    return (BASE / SUITE_FILE).read_text(encoding="utf-8")


def load_suite() -> dict:
    return yaml.safe_load(suite_text())


# ---------- page snapshot + selectors ----------
SNAPSHOT_JS = """() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  document.querySelectorAll('[data-heal-idx]').forEach((e) => e.removeAttribute('data-heal-idx'));
  const out = [];
  const textTags = ['p', 'span', 'strong', 'b', 'td', 'h1', 'h2', 'h3', 'label'];
  for (const el of document.querySelectorAll('input,textarea,select,button,a,[role=button],h1,h2,h3,p,span,strong,b,td')) {
    if (!visible(el)) continue;
    const tag = el.tagName.toLowerCase();
    const formy = ['input', 'textarea', 'select'].includes(tag);
    const text = formy ? null : (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
    if (textTags.includes(tag) && !text) continue;
    // nearest candidate ancestor (already tagged: querySelectorAll returns document order)
    const up = el.parentElement && el.parentElement.closest('[data-heal-idx]');
    el.setAttribute('data-heal-idx', String(out.length));
    out.push({
      parent: up ? Number(up.getAttribute('data-heal-idx')) : null,
      i: out.length, tag, type: el.getAttribute('type'), id: el.id || null, name: el.getAttribute('name'),
      testid: el.getAttribute('data-testid'), test: el.getAttribute('data-test'), aria: el.getAttribute('aria-label'),
      placeholder: el.getAttribute('placeholder'),
      label: el.labels && el.labels[0] ? el.labels[0].innerText.trim().replace(/\\s+/g, ' ').slice(0, 60) : null,
      text, disabled: !!el.disabled, cls: typeof el.className === 'string' && el.className ? el.className : null,
    });
    if (out.length >= 80) break;
  }
  return out;
}"""

_CLICKABLE = {"button", "a"}
_FILLABLE = {"input", "textarea", "select"}
_IDENT = re.compile(r"^[A-Za-z][\w-]*$")


def kind_ok(action: str, c: dict) -> bool:
    if action == "fill":
        return c["tag"] in _FILLABLE and not c["disabled"] and (c.get("type") or "text") not in ("submit", "button", "checkbox", "radio")
    if action == "click":
        return (c["tag"] in _CLICKABLE or (c["tag"] == "input" and c.get("type") in ("submit", "button"))) and not c["disabled"]
    return bool(c.get("text"))


def _q(v: str) -> str:
    return '"' + v.replace("\\", "\\\\").replace('"', '\\"') + '"'


def selector_options(c: dict) -> list[str]:
    """Stable selectors for an element, most robust first. Never positional (no nth-child)."""
    tag = c["tag"]
    out = []
    if c.get("testid"):
        out.append(f"[data-testid={_q(c['testid'])}]")
    if c.get("test"):
        out.append(f"[data-test={_q(c['test'])}]")
    if c.get("id") and _IDENT.match(c["id"]):
        out.append(f"#{c['id']}")
    if c.get("name"):
        out.append(f"{tag}[name={_q(c['name'])}]")
    if c.get("aria"):
        out.append(f"{tag}[aria-label={_q(c['aria'])}]")
    if c.get("text") and tag in ("button", "a", "h1", "h2", "h3") and len(c["text"]) <= 40:
        out.append(f"{tag}:text-is({_q(c['text'])})")
    if c.get("label") and tag in _FILLABLE:
        out.append(f"label:has-text({_q(c['label'])}) {tag}")
    if c.get("type") and tag == "input":
        out.append(f"input[type={_q(c['type'])}]")
    if c.get("cls"):
        classes = [x for x in c["cls"].split() if _IDENT.match(x)]
        if classes:
            out.append(f"{tag}." + ".".join(classes))
    return out


def describe(c: dict) -> str:
    bits = [c["tag"]]
    for k in ("type", "id", "name", "testid", "test", "aria", "placeholder", "label", "cls"):
        if c.get(k):
            bits.append(f'{k}="{c[k]}"')
    if c.get("text"):
        bits.append(f'text="{c["text"]}"')
    if c.get("disabled"):
        bits.append("disabled")
    return f"[{c['i']}] " + " ".join(bits)


def narrow(chosen: dict, candidates: list[dict]) -> dict:
    """For text checks: step from a wrapper ("Order total ₹15,998") into its only text-bearing child
    ("₹15,998"). Structural only: it never looks at whether the text is right."""
    while True:
        kids = [c for c in candidates if c.get("parent") == chosen["i"] and c.get("text")]
        if len(kids) != 1 or len(kids[0]["text"]) >= len(chosen.get("text") or ""):
            return chosen
        chosen = kids[0]


HEAL_SCHEMA = {
    "type": "object",
    "properties": {
        "index": {"type": "integer", "description": "candidate number, or -1 if none fits"},
        "reason": {"type": "string", "description": "at most 20 words"},
        "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
    },
    "required": ["index", "reason", "confidence"],
}


def heal_prompt(step: dict, candidates: list[dict]) -> str:
    what = {"fill": "type into", "click": "click", "expect_text": "read the text of"}[step["action"]]
    lines = "\n".join(describe(c) for c in candidates)
    return (
        "A UI test step broke after the web app changed: its CSS selector no longer finds the element.\n"
        f"The step wants to {what}: {step.get('intent')}\n"
        f"Old selector: {step['selector']}\n"
        + (f"Value to type: {step['value']}\n" if step.get("value") else "")
        + "Pick the ONE visible element below that the step means. Ignore look-alikes (help links, disabled "
        "or alternative sign-in buttons, other products). If none of them is clearly the intended element, "
        "answer -1. Do not judge whether the app is correct; only find the element. "
        "To read text, pick the innermost element that holds just the value, not a wrapper that also has a label. "
        "Give the reason in at most 20 words, naming the attribute or text that identifies it.\n\n"
        f"Visible elements:\n{lines}"
    )


# ---------- run ----------
@dataclass
class StepResult:
    n: int
    action: str
    intent: str | None
    selector: str | None
    status: str = "pending"  # passed | healed | bug | broken | skipped
    detail: str = ""
    healed: dict | None = None
    expected: str | None = None
    actual: str | None = None
    shot: str | None = None
    ms: int = 0


@dataclass
class Run:
    version: str
    heal: bool
    steps: list[StepResult] = field(default_factory=list)
    llm_calls: int = 0

    def verdict(self) -> dict:
        healed = [s for s in self.steps if s.status == "healed"]
        bug = next((s for s in self.steps if s.status == "bug"), None)
        broken = next((s for s in self.steps if s.status == "broken"), None)
        if bug:
            return {"status": "bug", "headline": f"Likely product bug at step {bug.n}",
                    "detail": f"Expected {bug.expected!r}, got {bug.actual!r}. Assertions are never healed, so this is reported, not patched."
                    + (f" {len(healed)} locator(s) were healed before it." if healed else "")}
        if broken:
            return {"status": "broken", "headline": f"Test broke at step {broken.n}",
                    "detail": broken.detail + ("" if self.heal else " Self-healing was off.")}
        if healed:
            return {"status": "healed", "headline": f"Passed after healing {len(healed)} locator(s)",
                    "detail": "The app behaves the same; only selectors changed. Review the patch below."}
        return {"status": "passed", "headline": "Passed", "detail": "Every step passed with the original selectors."}


def patch(original: str, run: Run) -> str | None:
    new = {s.n: s.healed["selector"] for s in run.steps if s.healed}
    if not new:
        return None
    out, step = [], 0
    for line in original.splitlines(keepends=True):
        if line.lstrip().startswith("- action:"):
            step += 1
        m = re.match(r"^(\s*)selector:\s*", line)
        if m and step in new:
            sel = new[step]
            quoted = f"'{sel}'" if "'" not in sel else json.dumps(sel, ensure_ascii=False)  # YAML single quotes: no escaping
            line = f"{m.group(1)}selector: {quoted}\n"
        out.append(line)
    return "".join(difflib.unified_diff(original.splitlines(keepends=True), out, SUITE_FILE, f"{SUITE_FILE} (healed)", n=1))


class Runner:
    def __init__(self, channel: str = "chrome"):
        self.channel = channel
        self.memory: dict[str, tuple[float, dict]] = {}
        self._pw = None
        self._browser = None
        self._lock = asyncio.Lock()
        self._slots = asyncio.Semaphore(MAX_RUNS)

    async def browser(self):
        async with self._lock:
            if self._browser is None or not self._browser.is_connected():
                from playwright.async_api import async_playwright

                self._pw = self._pw or await async_playwright().start()
                kwargs = {"channel": self.channel} if self.channel else {}
                self._browser = await self._pw.chromium.launch(headless=True, **kwargs)
            return self._browser

    async def close(self) -> None:
        if self._browser:
            await self._browser.close()
        if self._pw:
            await self._pw.stop()

    async def run(self, version: str, heal: bool, llm: Llm) -> dict:
        """Whole run; returns the final summary."""
        out: dict = {}
        async for event in self.stream(version, heal, llm):
            if event["type"] == "done":
                out = event
        return out

    async def stream(self, version: str, heal: bool, llm: Llm):
        """Yields {"type": "start"}, then {"type": "step"} as each step finishes, then {"type": "done"}."""
        if version not in VERSIONS:
            raise ValueError("unknown version")
        async with self._slots:
            browser = await self.browser()
            ctx = await browser.new_context(viewport={"width": 1000, "height": 640}, java_script_enabled=True)
            try:
                async for event in self._run(ctx, version, heal, llm):
                    yield event
            finally:
                await ctx.close()

    async def _run(self, ctx, version: str, heal: bool, llm: Llm):
        html = app_html(version)
        blocked: list[str] = []

        async def route(r):  # sealed sandbox: only the in-memory shop answers
            if r.request.url.split("#")[0].rstrip("/") == ORIGIN:
                await r.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
            else:
                blocked.append(r.request.url[:120])
                await r.abort()

        await ctx.route("**/*", route)
        page = await ctx.new_page()
        page.set_default_timeout(STEP_TIMEOUT_MS)
        suite = load_suite()
        run = Run(version, heal)
        started = time.perf_counter()
        stop = False
        yield {"type": "start", "release": VERSIONS[version]["label"], "heal": heal, "total": len(suite["steps"])}
        for n, step in enumerate(suite["steps"], 1):
            res = StepResult(n, step["action"], step.get("intent"), step.get("selector"))
            run.steps.append(res)
            if stop:
                res.status = "skipped"
                yield {"type": "step", **res.__dict__}
                continue
            t0 = time.perf_counter()
            try:
                await self._step(page, step, res, run, llm)
            except Exception as exc:  # noqa: BLE001 - any browser error ends the run as "broken"
                res.status, res.detail = "broken", f"{type(exc).__name__}: {str(exc).splitlines()[0][:200]}"
            res.ms = round((time.perf_counter() - t0) * 1000)
            if res.status in ("bug", "broken"):
                res.shot = res.shot or await self._shot(page)
                stop = True
            yield {"type": "step", **res.__dict__}
        final = await self._shot(page)
        yield {
            "type": "done",
            "version": version,
            "release": VERSIONS[version]["label"],
            "heal": heal,
            "steps": [s.__dict__ for s in run.steps],
            "verdict": run.verdict(),
            "patch": patch(suite_text(), run),
            "final_shot": final,
            "llm_calls": run.llm_calls,
            "blocked_requests": blocked,
            "ms": round((time.perf_counter() - started) * 1000),
        }

    async def _find(self, page, selector: str):
        loc = page.locator(selector).filter(visible=True)
        try:
            await loc.first.wait_for(state="visible", timeout=FIND_TIMEOUT_MS)
        except Exception:  # noqa: BLE001
            return None, "no visible element matches"
        count = await loc.count()
        if count != 1:
            return None, f"{count} visible elements match"
        return loc, ""

    async def _step(self, page, step: dict, res: StepResult, run: Run, llm: Llm) -> None:
        action = step["action"]
        if action == "goto":
            await page.goto(ORIGIN + step.get("url", "/"))
            res.status = "passed"
            return
        loc, why = await self._find(page, step["selector"])
        if loc is None:
            if not run.heal:
                res.status, res.detail = "broken", f"Selector {step['selector']} failed: {why}."
                return
            healed = await self._heal(page, step, why, run, llm)
            if healed is None:
                res.status = "broken"
                res.detail = f"Selector {step['selector']} failed ({why}) and no element on the page clearly matches: {step.get('intent')}."
                return
            res.healed = healed
            loc = page.locator(healed["selector"]).filter(visible=True)
            res.shot = await self._shot(page, loc)
        if action == "fill":
            await loc.fill(str(step["value"]))
        elif action == "click":
            await loc.click()
        elif action == "expect_text":
            actual = re.sub(r"\s+", " ", (await loc.inner_text()).strip())
            want = step.get("equals", step.get("contains"))
            ok = actual == want if "equals" in step else str(want) in actual
            if not ok:
                res.status, res.expected, res.actual = "bug", str(want), actual
                res.detail = "The element was found but its text is wrong."
                return
        res.status = "healed" if res.healed else "passed"

    async def _heal(self, page, step: dict, why: str, run: Run, llm: Llm) -> dict | None:
        candidates = await page.evaluate(SNAPSHOT_JS)
        fitting = [c for c in candidates if kind_ok(step["action"], c)]
        if not fitting:
            return None
        prompt = heal_prompt(step, fitting)
        key = hashlib.sha256(prompt.encode()).hexdigest()
        t0 = time.perf_counter()
        remembered = self.memory.get(key)
        if remembered and time.time() - remembered[0] < MEMORY_TTL_S:
            pick, cached = remembered[1], True
        else:
            run.llm_calls += 1
            cached = False
            try:
                pick = json.loads(await llm(prompt, HEAL_SCHEMA))
            except (json.JSONDecodeError, TypeError):
                return None
        chosen = next((c for c in fitting if c["i"] == pick.get("index")), None)
        if chosen is None or pick.get("confidence") == "low":
            return None
        narrowed = False
        if step["action"] == "expect_text" and "equals" in step:
            # an exact-match check needs the element holding just the value; "contains" checks keep the wrapper
            chosen = narrow(chosen, candidates)
            narrowed = chosen["i"] != pick.get("index")
        for sel in selector_options(chosen):
            loc = page.locator(sel).filter(visible=True)
            try:
                if await loc.count() != 1:
                    continue
                if await loc.first.get_attribute("data-heal-idx") != str(chosen["i"]):
                    continue
            except Exception:  # noqa: BLE001, S112 - a selector the engine rejects is just skipped
                continue
            if not cached:
                if len(self.memory) > 500:
                    self.memory.clear()
                self.memory[key] = (time.time(), pick)
            return {
                "selector": sel,
                "cached": cached,
                "old": step["selector"],
                "why_broken": why,
                "element": describe(chosen).split("] ", 1)[1],
                "reason": str(pick.get("reason", ""))[:300],
                "confidence": pick.get("confidence"),
                "checks": ["Unique among visible elements", f"Right kind of element to {step['action'].replace('_', ' ')}",
                           "Narrowed to the inner element that holds the text (not its label)" if narrowed
                           else "Points at the element the model chose",
                           "Stable: no position or index in the selector"],
                "llm_ms": round((time.perf_counter() - t0) * 1000),
            }
        return None

    @staticmethod
    async def _shot(page, highlight=None) -> str | None:
        try:
            if highlight is not None:
                await highlight.evaluate("el => { el.style.outline = '3px solid #e11d48'; el.style.outlineOffset = '2px'; }")
            data = await page.screenshot(type="jpeg", quality=55)
            if highlight is not None:
                await highlight.evaluate("el => { el.style.outline = ''; }")
            return "data:image/jpeg;base64," + base64.b64encode(data).decode()
        except Exception:  # noqa: BLE001
            return None


def info() -> dict[str, Any]:
    return {
        "suite": suite_text(),
        "versions": [{"id": k, **v} for k, v in VERSIONS.items()],
        "apps": {k: app_html(k) for k in VERSIONS},
    }
