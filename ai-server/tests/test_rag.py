"""Hybrid retrieval without Ollama: embeddings are replaced by a bag-of-words stub."""

import numpy as np
import pytest

from gateway import rag
from gateway.ingest_sanity import Chunk
from gateway.rag import Bm25, Index, tokenize

VOCAB = ["nim", "vllm", "selenium", "test", "chrome", "react", "sanity", "mcp", "jira", "notion"]


async def fake_embed(texts, settings, client):
    vecs = np.array([[t.lower().count(w) for w in VOCAB] for t in texts], dtype=np.float32) + 1e-3
    return vecs / np.linalg.norm(vecs, axis=1, keepdims=True)


@pytest.fixture
def index(settings, monkeypatch):
    monkeypatch.setattr(rag, "embed", fake_embed)
    idx = Index(settings)
    docs = [
        ("gpu", "Served NIM and vLLM models on DGX"),
        ("qa", "Self-healing Selenium test agent driving Chrome"),
        ("web", "React and Sanity portfolio site"),
        ("mcp", "MCP workspace connecting Jira and Notion"),
    ]
    idx.chunks = [Chunk(f"{d}#{i}", d, "project", d, None, t) for d, t in docs for i in range(3)]
    return idx


def test_tokenize_lowercases_and_drops_punctuation():
    assert tokenize("NVIDIA NIM, vLLM!") == ["nvidia", "nim", "vllm"]


def test_bm25_prefers_matching_doc():
    bm = Bm25([tokenize("selenium chrome tests"), tokenize("react sanity site")])
    s = bm.scores(tokenize("selenium"))
    assert s[0] > s[1] == 0


async def test_search_ranks_relevant_doc_first(index):
    index.vectors = await fake_embed([c.text for c in index.chunks], None, None)
    index._rebuild_bm25()
    hits = await index.search("Which project used Selenium and Chrome?", client=None, k=3)
    assert hits[0]["doc_id"] == "qa"


async def test_search_caps_two_chunks_per_document(index):
    index.vectors = await fake_embed([c.text for c in index.chunks], None, None)
    index._rebuild_bm25()
    hits = await index.search("NIM vLLM", client=None, k=4)
    per_doc = {}
    for h in hits:
        per_doc[h["doc_id"]] = per_doc.get(h["doc_id"], 0) + 1
    assert max(per_doc.values()) <= 2
    assert hits[0]["doc_id"] == "gpu"


async def test_empty_index_returns_nothing(settings):
    assert await Index(settings).search("anything", client=None) == []


async def test_generic_question_follows_dense_ranking(index):
    """Only stopwords/generic words: BM25 has nothing useful, dense ranking decides."""
    index.vectors = await fake_embed([c.text for c in index.chunks], None, None)
    index._rebuild_bm25()
    assert tokenize("Where have you worked?") == []
    hits = await index.search("Where have you worked? mcp", client=None, k=2)
    assert hits[0]["doc_id"] == "mcp"
