from gateway.config import Settings
from gateway.studio import normalise_draft, preview_notes

NOTES = "Built a RAG assistant for 1,200 support agents. Cut handling time by 35%. Used vLLM and Milvus."


def test_draft_drops_invented_numbers():
    out = normalise_draft("project", {
        "title": "Support RAG", "tagline": "Answers for 1200 agents", "role": "Lead", "problem": "Slow answers.",
        "solution": ["Built RAG.", "Served 5 million queries."],
        "results": [
            {"metric": "Handling time", "value": "-35%", "context": "after rollout"},
            {"metric": "Accuracy", "value": "95%", "context": "on evals"},
            {"metric": "Adoption", "value": "high", "context": ""},
        ],
        "highlights": ["Deployed for 1,200 agents", "Saved $2M"],
        "stackGroups": [{"label": "Serving", "items": ["vLLM"]}, {"label": "", "items": ["x"]}],
    }, NOTES)
    assert [r["value"] for r in out["results"]] == ["-35%"]  # 95% invented, "high" has no number
    assert out["solution"] == ["Built RAG."]
    assert out["highlights"] == ["Deployed for 1,200 agents"]
    assert out["stackGroups"] == [{"label": "Serving", "items": ["vLLM"]}]


def test_preview_formats_only_the_draft():
    doc = {"_id": "drafts.p1", "title": "Support RAG", "slug": "support-rag", "tagline": "t", "problem": "p",
           "visibility": "public", "results": [{"metric": "Time", "value": "35%", "context": "c"}]}
    notes = preview_notes("project", doc, Settings())
    assert len(notes) >= 1 and all("Support RAG" in n["title"] for n in notes)
    assert "35%" in notes[0]["text"]
