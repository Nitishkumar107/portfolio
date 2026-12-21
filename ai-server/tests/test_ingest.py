"""Chunking rules: what the twin may and may not see."""

from gateway.ingest_sanity import _clean, _company, _split, build_chunks

DATA = {
    "profile": {"firstName": "Nitish", "lastName": "Kumar", "headLine": "Forward Deployed AI Engineer"},
    "experiences": [
        {"_id": "exp-1", "position": "Sr. FDE", "company": "NstarX", "startDate": "2026-04-01", "current": True,
         "description": "Builds on-prem GenAI.", "aiNotes": "Prefers on-prem deployments."},
    ],
    "projects": [
        {"_id": "p-public", "title": "Public One", "slug": "public-one", "client": "Acme Corp"},
        {"_id": "p-secret", "title": "Secret One", "slug": "secret-one", "confidential": True, "client": "MegaBank"},
        {"_id": "p-twin", "title": "Twin Only", "slug": "twin-only", "visibility": "twin-only", "tagline": "Internal tool."},
    ],
}


def _by_doc(chunks):
    out = {}
    for c in chunks:
        out.setdefault(c.doc_id, []).append(c)
    return out


def test_confidential_client_is_never_indexed(settings):
    chunks = build_chunks(DATA, settings)
    assert not any("MegaBank" in c.text for c in chunks)
    secret = _by_doc(chunks)["p-secret"][0]
    assert "Client: confidential" in secret.text


def test_public_client_is_indexed(settings):
    assert "Client: Acme Corp" in _by_doc(build_chunks(DATA, settings))["p-public"][0].text


def test_twin_only_project_has_no_link(settings):
    docs = _by_doc(build_chunks(DATA, settings))
    assert docs["p-twin"][0].url is None
    assert docs["p-public"][0].url == "/projects/public-one"


def test_ai_notes_become_separate_chunks(settings):
    docs = _by_doc(build_chunks(DATA, settings))
    assert "Prefers on-prem" not in docs["exp-1"][0].text
    assert docs["exp-1-notes"][0].doc_type == "experience-notes"


def test_hash_changes_with_text(settings):
    a = build_chunks(DATA, settings)
    data2 = {**DATA, "profile": {**DATA["profile"], "headLine": "Changed"}}
    b = build_chunks(data2, settings)
    assert a[0].hash != b[0].hash
    assert a[-1].hash == b[-1].hash  # untouched docs keep their hash (no re-embedding)


def test_split_respects_max_chars():
    text = "\n\n".join(f"Paragraph {i} " + "word " * 40 for i in range(10))
    pieces = _split(text, 400)
    assert len(pieces) > 1
    assert all(len(p) <= 400 for p in pieces)


def test_clean_strips_latex():
    assert _clean(r"Cut latency by $\sim$40\%") == "Cut latency by ~40%"
    assert _clean(r"Saved $\mathbf{90\%}$ of time") == "Saved 90% of time"
    assert _clean("Cut cost from $40k to $5k") == "Cut cost from $40k to $5k"  # money is not LaTeX


def test_company_initials():
    assert _company("Hewlett-Packard Enterprises") == "Hewlett-Packard Enterprises (HPE)"
    assert _company("Bank of New York") == "Bank of New York (BNY)"
    assert _company("Ganraj Group") == "Ganraj Group"  # 2 letters: too short to help
    assert _company("NstarX") == "NstarX"
    assert _company("HCL") == "HCL"
    assert _company(None) is None


def test_experience_lists_projects_built_there(settings):
    data = {
        **DATA,
        "projects": [
            *DATA["projects"],
            {"_id": "p-lab", "title": "GenAI Lab", "tagline": "On-prem GenAI.", "companyId": "exp-1"},
            {"_id": "p-draft", "title": "Draft Ref", "companyId": "drafts.exp-1"},
        ],
    }
    exp = _by_doc(build_chunks(data, settings))["exp-1"][0].text
    assert "- GenAI Lab: On-prem GenAI." in exp
    assert "- Draft Ref" in exp
    assert "Public One" not in exp
