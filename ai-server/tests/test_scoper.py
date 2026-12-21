from gateway.scoper import COMPONENTS, normalise

SERVICES = [{"slug": "gen-ai", "title": "GenAI"}, {"slug": "automation", "title": "Automation"}]
WORK = [{"n": 1, "title": "Project: GenAI Lab", "url": "/projects/genai-lab", "text": "x"},
        {"n": 2, "title": "Project: Private", "url": None, "text": "y"}]


def test_normalise_fixes_bad_model_output():
    brief = normalise(
        {"service": "made-up", "complexity": "extreme", "deployment": "moon", "components": ["rag", "rag", "bogus"],
         "phases": [{"name": "P", "weeks": 99, "deliverables": ["d"] * 9}] * 6, "relevant_work": [1, 2, 7, "x"]},
        SERVICES, WORK, {"integrations": "Slack / Teams", "need": "help"},
    )
    assert brief["service"] == "gen-ai"
    assert brief["complexity"] == "medium" and brief["deployment"] == "cloud"
    comps = brief["components"]
    assert all(c in COMPONENTS for c in comps) and len(comps) == len(set(comps))
    for implied in ("vector_db", "embeddings", "ai_gateway", "observability", "llm_cloud", "team_chat_bot"):
        assert implied in comps
    assert len(brief["phases"]) == 4 and brief["phases"][0]["weeks"] == 12 and len(brief["phases"][0]["deliverables"]) == 5
    assert brief["relevant_work"] == [{"title": "GenAI Lab", "url": "/projects/genai-lab"}]  # no url -> not linked


def test_onprem_gets_local_llm_and_a_channel():
    brief = normalise({"deployment": "on-prem", "components": ["nl2sql"]}, SERVICES, [], {})
    assert {"llm_onprem", "business_db", "web_chat"} <= set(brief["components"])
    assert "llm_cloud" not in brief["components"]
