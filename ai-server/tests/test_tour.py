import struct

from gateway.tour import clean_steps, wav_bytes

NOTES = "Senior engineer at NstarX since 2026. 7+ years. Built GenAI Lab on DGX H200."


def test_clean_steps_orders_dedupes_and_drops_unknown_numbers():
    steps = clean_steps("recruiter", [
        {"section": "projects", "text": "I built GenAI Lab on DGX H200. It served 10,000 users."},
        {"section": "home", "text": "Hi, this is a quick tour by my AI twin."},
        {"section": "home", "text": "duplicate"},
        {"section": "nowhere", "text": "x"},
        {"section": "about", "text": "I have 7+ years in AI."},
    ], NOTES)
    assert [s["section"] for s in steps] == ["home", "about", "projects", "contact"]  # closing always added
    assert steps[2]["text"] == "I built GenAI Lab on DGX H200."  # 10,000 isn't in the notes


def test_wav_header():
    wav = wav_bytes(b"\x00\x00" * 24000)
    assert wav[:4] == b"RIFF" and wav[8:12] == b"WAVE"
    assert struct.unpack("<I", wav[24:28])[0] == 24000 and len(wav) == 44 + 48000


def test_gendered_pronouns_are_never_spoken():
    steps = clean_steps("client", [
        {"section": "home", "text": "Welcome to his portfolio. He builds AI."},
        {"section": "services", "text": "I build RAG systems. She is great."},
    ], NOTES, "Nitish")
    by = {s["section"]: s["text"] for s in steps}
    assert by["home"] == "Hi, I'm Nitish's AI twin. Here's a quick tour of my work."
    assert by["services"] == "I build RAG systems."
    assert "contact" in by  # closing always present
