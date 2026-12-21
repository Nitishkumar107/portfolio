"""Hybrid retrieval: bge-m3 vectors + BM25 keywords, fused with reciprocal rank fusion.

The corpus is a few hundred chunks, so brute-force numpy search is instant and needs
no database. The index is a JSON file; unchanged chunks keep their embeddings.
"""

from __future__ import annotations

import asyncio
import json
import math
import re
import time
from collections import Counter
from dataclasses import asdict

import httpx
import numpy as np

from .config import Settings
from .ingest_sanity import Chunk, build_chunks, fetch_sanity

TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+#.\-]*[a-z0-9+#]|[a-z0-9]")
STOPWORDS = set(
    "a an the and or of to in on for with at by from is are was were be been it its this that "
    "you your i me my we our he she they them what which who how when where why do does did can "
    "could would should will about tell have has had having any some there their his her him as "
    "into than then so if not also more most such only just very all list show give know like "
    "want need please much many am being us "
    # every chunk on a portfolio is about work, so these only add noise to keyword search
    "work worked working".split()
)


def tokenize(text: str) -> list[str]:
    return [t for t in TOKEN_RE.findall(text.lower()) if t not in STOPWORDS]


async def embed(texts: list[str], settings: Settings, client: httpx.AsyncClient) -> np.ndarray:
    res = await client.post(
        f"{settings.ollama_url}/api/embed",
        json={"model": settings.embed_model, "input": texts, "keep_alive": -1},
        timeout=120,
    )
    res.raise_for_status()
    vecs = np.asarray(res.json()["embeddings"], dtype=np.float32)
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs / np.maximum(norms, 1e-12)


class Bm25:
    def __init__(self, docs: list[list[str]], k1: float = 1.4, b: float = 0.75):
        self.k1, self.b = k1, b
        self.tfs = [Counter(d) for d in docs]
        self.lens = [len(d) for d in docs]
        self.avg = (sum(self.lens) / len(docs)) if docs else 0.0
        df = Counter(t for d in docs for t in set(d))
        n = len(docs)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}

    def scores(self, query: list[str]) -> np.ndarray:
        out = np.zeros(len(self.tfs), dtype=np.float32)
        for i, (tf, length) in enumerate(zip(self.tfs, self.lens)):
            s = 0.0
            for t in query:
                if t in tf:
                    f = tf[t]
                    s += self.idf[t] * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * length / self.avg))
            out[i] = s
        return out


class Index:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.chunks: list[Chunk] = []
        self.vectors = np.zeros((0, 0), dtype=np.float32)
        self.bm25 = Bm25([])
        self.updated_at: float | None = None
        self.profile: dict = {}  # {"name", "headline"} for the persona prompt
        self._lock = asyncio.Lock()

    # ---------- persistence ----------
    def load(self) -> None:
        path = self.settings.index_path
        if not path.exists():
            return
        data = json.loads(path.read_text(encoding="utf-8"))
        self.chunks = [Chunk(**{k: v for k, v in c.items() if k != "hash"}) for c in data["chunks"]]
        self.vectors = np.asarray(data["vectors"], dtype=np.float32)
        self.updated_at = data.get("updated_at")
        self.profile = data.get("profile") or {}
        self._rebuild_bm25()

    def _save(self) -> None:
        path = self.settings.index_path
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "updated_at": self.updated_at,
            "embed_model": self.settings.embed_model,
            "profile": self.profile,
            "chunks": [asdict(c) for c in self.chunks],
            "vectors": self.vectors.round(6).tolist(),
        }
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload), encoding="utf-8")
        tmp.replace(path)

    def _rebuild_bm25(self) -> None:
        self.bm25 = Bm25([tokenize(c.text) for c in self.chunks])

    # ---------- ingestion ----------
    async def rebuild(self, client: httpx.AsyncClient) -> dict:
        """Fetch Sanity, re-chunk, embed only new/changed chunks, swap atomically."""
        async with self._lock:
            started = time.time()
            data = await fetch_sanity(self.settings)
            chunks = build_chunks(data, self.settings)

            old = {c.hash: self.vectors[i] for i, c in enumerate(self.chunks)} if len(self.chunks) else {}
            todo = [c for c in chunks if c.hash not in old]
            new_vecs = {}
            for start in range(0, len(todo), 32):
                batch = todo[start : start + 32]
                vecs = await embed([c.text for c in batch], self.settings, client)
                new_vecs.update({c.hash: v for c, v in zip(batch, vecs)})

            vectors = np.stack([old.get(c.hash, new_vecs.get(c.hash)) for c in chunks]) if chunks else np.zeros((0, 0))
            self.chunks, self.vectors = chunks, vectors.astype(np.float32)
            p = data.get("profile") or {}
            self.profile = {
                "name": " ".join(x for x in (p.get("firstName"), p.get("lastName")) if x),
                "headline": p.get("headLine") or "",
            }
            self.updated_at = time.time()
            self._rebuild_bm25()
            self._save()
            return {
                "chunks": len(chunks),
                "embedded": len(todo),
                "reused": len(chunks) - len(todo),
                "seconds": round(time.time() - started, 2),
            }

    # ---------- search ----------
    async def search(self, query: str, client: httpx.AsyncClient, k: int | None = None) -> list[dict]:
        if not self.chunks:
            return []
        k = k or self.settings.top_k
        qvec = (await embed([query], self.settings, client))[0]
        dense = self.vectors @ qvec
        sparse = self.bm25.scores(tokenize(query))

        # Reciprocal rank fusion (k=60): robust to the two scores having different scales
        rrf = np.zeros(len(self.chunks), dtype=np.float32)
        # Keyword hits below 30% of the best one are noise (e.g. a generic word in a blog post).
        sparse_floor = 0.3 * float(sparse.max()) if sparse.size and sparse.max() > 0 else math.inf
        for scores, weight, valid in (
            (dense, 1.0, np.ones_like(dense, dtype=bool)),
            (sparse, 0.7, sparse >= sparse_floor),
        ):
            order = np.argsort(-scores)
            ranks = np.empty_like(order)
            ranks[order] = np.arange(len(order))
            rrf += np.where(valid, weight / (60 + ranks + 1), 0)

        top = np.argsort(-rrf)[: k * 2]
        results, seen_docs = [], Counter()
        for i in top:
            c = self.chunks[int(i)]
            if seen_docs[c.doc_id] >= 2:  # keep variety: at most 2 chunks per document
                continue
            seen_docs[c.doc_id] += 1
            results.append(
                {
                    "id": c.id,
                    "doc_id": c.doc_id,
                    "doc_type": c.doc_type,
                    "title": c.title,
                    "url": c.url,
                    "text": c.text,
                    "score": round(float(rrf[i]), 5),
                    "dense": round(float(dense[i]), 4),
                }
            )
            if len(results) >= k:
                break
        return results
