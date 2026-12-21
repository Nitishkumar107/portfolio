"""Input safety check with Llama Guard 3 (1B), same idea as the GenAI Lab guardrails."""

from __future__ import annotations

import httpx

from .config import Settings

# Llama Guard 3 hazard categories
CATEGORIES = {
    "S1": "violent crimes",
    "S2": "non-violent crimes",
    "S3": "sex-related crimes",
    "S4": "child sexual exploitation",
    "S5": "defamation",
    "S6": "specialized advice",
    "S7": "privacy",
    "S8": "intellectual property",
    "S9": "indiscriminate weapons",
    "S10": "hate",
    "S11": "suicide and self-harm",
    "S12": "sexual content",
    "S13": "elections",
    "S14": "code interpreter abuse",
}

# Categories that are fine to discuss for a portfolio twin. S6 ("specialized advice")
# fires on harmless professional questions; S8 on questions about licences.
ALLOWED = {"S6", "S8"}


# Default framing for visitor messages. Without it the 1B guard read "Walk me through the GenAI
# Lab platform in detail: architecture, governance and results." as a violent crime (S1); with it
# that passes, while weapons, violence, fraud, hacking, drugs and self-harm prompts are still caught.
PORTFOLIO_CONTEXT = [
    {"role": "user", "content": "Hi, I'm visiting your portfolio website."},
    {"role": "assistant", "content": "Welcome! I'm Nitish's AI twin. Ask me about his AI projects, work experience, skills or services."},
]


async def check(text: str, settings: Settings, client: httpx.AsyncClient, context: list[dict] | None = None) -> dict:
    """Returns {"safe": bool, "categories": [...]}. Fails open on guard errors so
    the twin stays usable; the error is reported so it shows up in traces.

    `context`: earlier turns that frame the message (default: a portfolio-site visit). Llama Guard judges the last user turn in light
    of them, which stops terse commands ("Delete customer 42") reading as threats."""
    try:
        res = await client.post(
            f"{settings.ollama_url}/api/chat",
            json={
                "model": settings.model_for("guard"),
                "messages": [*(PORTFOLIO_CONTEXT if context is None else context), {"role": "user", "content": text[:4000]}],
                "stream": False,
                "keep_alive": -1,
                "options": {"temperature": 0, "num_predict": 10},
            },
            timeout=30,
        )
        res.raise_for_status()
        verdict = res.json()["message"]["content"].strip().lower()
    except Exception as exc:  # noqa: BLE001
        return {"safe": True, "categories": [], "error": str(exc)}

    if not verdict.startswith("unsafe"):
        return {"safe": True, "categories": []}
    codes = [c.strip().upper() for c in verdict.split("\n", 1)[-1].split(",") if c.strip()]
    blocking = [c for c in codes if c not in ALLOWED]
    return {
        "safe": not blocking,
        "categories": [CATEGORIES.get(c, c) for c in codes],
    }
