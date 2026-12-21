import json
import re

import pytest

from gateway import lab_testagent
from gateway.lab_testagent import Runner, kind_ok, selector_options

# intent keyword -> substring of the right candidate's description (what a careful model would pick)
ORACLE = {
    "Email field": 'name="email"',
    "Password field": 'name="password"',
    "submits the sign-in form": 'text="Sign in"',
    "Greeting": "greeting",
    "Trail 2P Tent to the cart": "add-to-bag-trail-2p-tent",
    "shopping cart": "Open bag",
    "Quantity of Trail 2P Tent": "qty[trail-2p-tent]",
    "recalculates": "Recalculate",
    "total price": "bag-total",
    "places the order": "place-order",
}


def oracle(calls):
    async def llm(prompt, schema):
        calls.append(prompt)
        intent = re.search(r"wants to [a-z ]+?: (.+)", prompt).group(1)
        want = next(v for k, v in ORACLE.items() if k in intent)
        line = next(x for x in prompt.splitlines() if x.startswith("[") and want in x)
        return json.dumps({"index": int(line[1 : line.index("]")]), "reason": "matches the intent", "confidence": "high"})

    return llm


@pytest.fixture
async def runner():
    pytest.importorskip("playwright")
    r = Runner("chrome")  # one per test: a browser belongs to the event loop that launched it
    yield r
    await r.close()


async def _run(runner, version, heal, llm):
    try:
        return await runner.run(version, heal, llm)
    except Exception as exc:
        if "Executable doesn't exist" in str(exc) or "chrome" in str(exc).lower() and "not found" in str(exc).lower():
            pytest.skip("no Chrome on this machine")
        raise


async def test_release_1_passes_without_the_model(runner):
    calls = []
    out = await _run(runner, "v1", True, oracle(calls))
    assert out["verdict"]["status"] == "passed" and not calls
    assert all(s["status"] == "passed" for s in out["steps"])
    assert out["blocked_requests"] == [] and out["final_shot"].startswith("data:image/jpeg")


async def test_redesign_breaks_without_healing(runner):
    out = await _run(runner, "v2", False, oracle([]))
    assert out["verdict"]["status"] == "broken"
    assert [s["status"] for s in out["steps"][:3]] == ["passed", "broken", "skipped"]


async def test_redesign_heals_and_patches_then_remembers(runner):
    runner.memory.clear()
    calls = []
    out = await _run(runner, "v2", True, oracle(calls))
    assert out["verdict"]["status"] == "healed", out["verdict"]
    healed = {s["n"]: s["healed"]["selector"] for s in out["steps"] if s["healed"]}
    assert healed[2] == 'input[name="email"]'
    assert healed[4] == 'button:text-is("Sign in")'  # not the disabled SSO button or the help link
    assert healed[10] == '[data-testid="bag-total"]'
    assert out["steps"][-1]["status"] == "passed"  # plain `h1` still works (visible elements only)
    assert """+    selector: 'input[name="email"]'""" in out["patch"]
    import yaml

    patched = [x[1:] for x in out["patch"].splitlines() if x.startswith("+    selector")]
    assert yaml.safe_load(patched[0].strip())["selector"] == 'input[name="email"]'
    assert len(calls) == out["llm_calls"] == 10
    again = await _run(runner, "v2", True, oracle(calls))
    assert again["verdict"]["status"] == "healed" and again["llm_calls"] == 0
    assert all(s["healed"]["cached"] for s in again["steps"] if s["healed"])


async def test_real_bug_is_reported_not_healed(runner):
    out = await _run(runner, "v3", True, oracle([]))
    bug = next(s for s in out["steps"] if s["status"] == "bug")
    assert bug["n"] == 10 and bug["expected"] == "₹15,998" and bug["actual"] == "₹7,999"
    assert out["verdict"]["status"] == "bug"
    assert out["steps"][10]["status"] == "skipped"
    assert out["patch"] is not None and "15,998" not in out["patch"].split("+++", 1)[1].replace("equals: ₹15,998", "")


async def test_no_confident_match_means_broken_not_guessing(runner):
    async def unsure(prompt, schema):
        return json.dumps({"index": -1, "reason": "nothing fits", "confidence": "low"})

    runner.memory.clear()
    out = await _run(runner, "v2", True, unsure)
    assert out["steps"][1]["status"] == "broken" and "no element" in out["steps"][1]["detail"]


async def test_stream_yields_each_step(runner):
    events = [e async for e in runner.stream("v1", True, oracle([]))]
    assert events[0]["type"] == "start" and events[-1]["type"] == "done"
    assert [e["n"] for e in events if e["type"] == "step"] == list(range(1, 13))


async def test_sandbox_blocks_everything_else(runner, monkeypatch):
    html = lab_testagent.app_html("v1").replace("</body>", '<img src="https://evil.example/x.png"></body>')
    monkeypatch.setattr(lab_testagent, "app_html", lambda v: html)
    out = await _run(runner, "v1", True, oracle([]))
    assert out["blocked_requests"] == ["https://evil.example/x.png"]


def test_selector_options_are_stable_and_kinds_are_checked():
    c = {"i": 3, "tag": "button", "type": "submit", "id": None, "name": None, "testid": None, "test": None, "aria": None,
         "placeholder": None, "label": None, "text": "Sign in", "disabled": False, "cls": "btn-primary"}
    opts = selector_options(c)
    assert opts[0] == 'button:text-is("Sign in")' and all("nth" not in o for o in opts)
    assert kind_ok("click", c) and not kind_ok("fill", c)
    assert not kind_ok("click", {**c, "disabled": True})
    assert kind_ok("fill", {**c, "tag": "input", "type": "email"})


def test_text_checks_narrow_from_a_labelled_wrapper_to_the_value():
    from gateway.lab_testagent import narrow

    wrap = {"i": 1, "parent": None, "tag": "p", "text": "Order total ₹15,998"}
    value = {"i": 2, "parent": 1, "tag": "span", "text": "₹15,998"}
    other = {"i": 3, "parent": None, "tag": "h2", "text": "Your bag"}
    assert narrow(wrap, [wrap, value, other]) == value
    two = [wrap, value, {"i": 4, "parent": 1, "tag": "b", "text": "x"}]
    assert narrow(wrap, two) == wrap  # ambiguous: keep the model's choice


async def test_model_picking_the_wrapper_still_reads_the_value(runner):
    calls = []
    base = oracle(calls)

    async def picks_wrapper(prompt, schema):
        if "total price" in prompt:  # choose the labelled <p>, like the live model once did
            line = next(x for x in prompt.splitlines() if x.startswith("[") and 'text="Order total' in x)
            return json.dumps({"index": int(line[1 : line.index("]")]), "reason": "total", "confidence": "high"})
        return await base(prompt, schema)

    runner.memory.clear()
    out = await _run(runner, "v2", True, picks_wrapper)
    assert out["verdict"]["status"] == "healed", out["verdict"]
    step = out["steps"][9]
    assert step["healed"]["selector"] == '[data-testid="bag-total"]'
    assert any("Narrowed" in c for c in step["healed"]["checks"])
    bug = await _run(runner, "v3", True, picks_wrapper)
    assert bug["verdict"]["status"] == "bug"  # narrowing never hides the real bug
