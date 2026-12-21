"""Voice building blocks that run without a GPU."""

from pathlib import Path

import numpy as np
import pytest

from gateway.persona import build_system_prompt, group_docs
from gateway.voice.sentences import SentenceSplitter
from gateway.voice.token import TokenVerifier, sign
from gateway.voice.tts import language_of, speakable


def stream(text: str, step: int = 3) -> list[str]:
    sp = SentenceSplitter()
    out = []
    for i in range(0, len(text), step):
        out += sp.feed(text[i : i + step])
    return out + sp.flush()


def test_splits_sentences_while_streaming():
    pieces = stream("I build private GenAI platforms. They run on-prem! Want to know more?")
    assert pieces == ["I build private GenAI platforms.", "They run on-prem!", "Want to know more?"]


def test_does_not_split_abbreviations_or_decimals():
    pieces = stream("I was a Sr. Tech Lead at HCL. Latency dropped by 3.5 times overall.")
    assert pieces == ["I was a Sr. Tech Lead at HCL.", "Latency dropped by 3.5 times overall."]


def test_first_piece_may_break_at_comma_for_faster_first_audio():
    pieces = stream("At NstarX I lead forward deployed engineering work, mostly on-prem GenAI for enterprises")
    assert len(pieces) == 2 and pieces[0].endswith(",")


def test_first_piece_short_comma_and_word_fallback():
    assert stream("At NstarX, I built an on-prem GenAI platform.")[0] == "At NstarX,"
    long = stream("I built an enterprise grade on premises generative AI platform for a very large customer")
    assert len(long) == 2 and len(long[0]) <= 60 and not long[0].endswith(" ")


def test_hindi_danda_ends_sentence():
    assert stream("मैं एक एआई इंजीनियर हूँ। मैं ऑन-प्रेम सिस्टम बनाता हूँ।") == [
        "मैं एक एआई इंजीनियर हूँ।",
        "मैं ऑन-प्रेम सिस्टम बनाता हूँ।",
    ]


def test_speakable_strips_markdown_citations_and_links():
    text = "I built **GenAI Lab** [1][2]. Book via the [contact form](#contact) or https://x.dev 🚀"
    assert speakable(text) == "I built GenAI Lab. Book via the contact form or"
    assert language_of("नमस्ते") == "hi" and language_of("hello") == "en"


def test_token_roundtrip_single_use_and_expiry():
    v = TokenVerifier("secret")
    t = sign("secret", ip="1.2.3.4", sid="abc", ttl_s=60, now=1000)
    assert v.verify(t, now=1010)["ip"] == "1.2.3.4"
    assert v.verify(t, now=1011) is None  # replay
    assert TokenVerifier("secret").verify(t, now=1061) is None  # expired
    assert TokenVerifier("other").verify(t, now=1010) is None  # wrong key
    tampered = t[:-2] + ("AA" if not t.endswith("AA") else "BB")
    assert TokenVerifier("secret").verify(tampered, now=1010) is None
    assert TokenVerifier("").verify(t, now=1010) is None  # no key configured: refuse


def test_group_docs_numbers_documents_once():
    src = [
        {"doc_id": "a", "title": "A", "url": "/a", "text": "A\nfirst"},
        {"doc_id": "b", "title": "B", "url": None, "text": "B\nother"},
        {"doc_id": "a", "title": "A", "url": "/a", "text": "A\nsecond"},
    ]
    docs = group_docs(src)
    assert [d["n"] for d in docs] == [1, 2]
    assert docs[0]["text"] == "A\nfirst\nsecond"


def test_voice_prompt_is_spoken_style():
    docs = group_docs([{"doc_id": "a", "title": "A", "url": "/a", "text": "A\nfact"}])
    text = build_system_prompt({"name": "Ada Lovelace", "headline": "Engineer"}, docs, "text")
    voice = build_system_prompt({"name": "Ada Lovelace", "headline": "Engineer"}, docs, "voice")
    assert "Cite the notes" in text and "Cite the notes" not in voice
    assert "live voice call" in voice and "[1] A" in voice
    assert "first person as Ada" in voice


VAD_MODEL = Path(__file__).resolve().parents[1] / "models" / "silero_vad.onnx"


@pytest.mark.skipif(not VAD_MODEL.exists(), reason="voice models not downloaded")
def test_endpointer_ignores_noise():
    from gateway.voice.vad import Endpointer, SileroVad

    ep = Endpointer(SileroVad(str(VAD_MODEL)).stream())
    noise = (np.random.default_rng(0).normal(0, 300, 16_000 * 2)).astype("<i2").tobytes()
    assert ep.push(noise) == []
