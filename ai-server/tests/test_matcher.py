from gateway.matcher import normalise

DOCS = [
    {"n": 1, "title": "Project: GenAI Lab", "url": "/projects/genai-lab", "text": "RAG platform"},
    {"n": 2, "title": "Experience: Engineer at NstarX", "url": None, "text": "y"},
    {"n": 3, "title": "Project: Private thing", "url": None, "text": "z"},
]


def test_claims_need_citations_and_gaps_have_none():
    out = normalise({
        "requirements": [
            {"requirement": "RAG systems", "status": "strong", "evidence": [1, 1, 9], "note": "built"},
            {"requirement": "Kubernetes", "status": "strong", "evidence": [], "note": "claimed"},
            {"requirement": "Java", "status": "gap", "evidence": [2], "note": "none"},
            {"requirement": "Odd", "status": "excellent", "evidence": [], "note": ""},
        ],
        "projects": [3, 1, 2, 1, "x"],
    }, DOCS)
    r = {x["requirement"]: x for x in out["requirements"]}
    assert r["RAG systems"]["status"] == "strong" and r["RAG systems"]["evidence"] == [{"title": "GenAI Lab", "url": "/projects/genai-lab"}]
    assert r["Kubernetes"]["status"] == "gap"  # appears in no note at all -> gap
    assert r["Java"]["evidence"] == [] and r["Odd"]["status"] == "gap"
    assert out["score"] == 25
    assert out["projects"] == [{"title": "GenAI Lab", "url": "/projects/genai-lab"}]  # only linkable projects


def test_specific_terms_must_appear_in_cited_notes():
    docs = [{"n": 1, "title": "Skills", "url": None, "text": "Python, FastAPI, Kubernetes, Docker"}]
    out = normalise({"requirements": [
        {"requirement": "Kubernetes and Terraform", "status": "strong", "evidence": [1], "note": ""},
        {"requirement": "Java microservices", "status": "strong", "evidence": [1], "note": ""},
        {"requirement": "Strong Python and FastAPI", "status": "strong", "evidence": [1], "note": ""},
    ], "projects": []}, docs)
    assert [r["status"] for r in out["requirements"]] == ["partial", "gap", "strong"]


def test_missing_citation_is_repaired_from_other_notes():
    docs = [
        {"n": 1, "title": "About", "url": None, "text": "AI engineer at Google, good at algorithms"},
        {"n": 2, "title": "Skills", "url": None, "text": "TypeScript, React, Python"},
    ]
    out = normalise({"requirements": [
        {"requirement": "TypeScript/React is a plus", "status": "strong", "evidence": [], "note": ""},
        {"requirement": "Go and Rust", "status": "partial", "evidence": [1], "note": ""},
    ], "projects": []}, docs)
    ts, go = out["requirements"]
    assert ts["status"] == "strong" and ts["evidence"] == [{"title": "Skills", "url": None}]
    assert go["status"] == "gap"
