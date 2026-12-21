"""Vision Lab: read an invoice image into structured fields, then check its arithmetic in code.

The model only transcribes what is printed (no maths, no corrections). Code then checks every
line (qty x rate = amount), the subtotal, the tax at the printed rate and the grand total, and
says exactly which printed number is off and what it should be. Uploaded images stay in memory
for the one request and are never stored.
"""

from __future__ import annotations

import base64
import re
from datetime import date, datetime
from pathlib import Path

from .config import ROOT

SAMPLES_DIR = ROOT / "lab_vision" / "samples"
SAMPLES = {
    "office": {
        "title": "Office supplies",
        "note": "Clean digital invoice, 4 lines, GST 18%",
    },
    "hardware": {
        "title": "Hardware store photo",
        "note": "Tilted, slightly blurred photo of a bill",
    },
    "print": {
        "title": "Print shop",
        "note": "The vendor's own invoice has a mistake in it",
    },
}
MAX_IMAGE_BYTES = 3 * 1024 * 1024
TOLERANCE = 1.0  # rupees: printed values are rounded to 2 decimals, tax sometimes to whole rupees

SCHEMA = {
    "type": "object",
    "properties": {
        "vendor": {"type": "string"},
        "invoice_number": {"type": ["string", "null"]},
        "date": {"type": ["string", "null"]},
        "currency": {"type": ["string", "null"]},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "description": {"type": "string"},
                    "quantity": {"type": ["number", "null"]},
                    "unit_price": {"type": ["number", "null"]},
                    "amount": {"type": ["number", "null"]},
                },
                "required": ["description", "quantity", "unit_price", "amount"],
            },
        },
        "subtotal": {"type": ["number", "null"]},
        "tax_rate_percent": {"type": ["number", "null"]},
        "tax": {"type": ["number", "null"]},
        "total": {"type": ["number", "null"]},
    },
    "required": [
        "vendor",
        "invoice_number",
        "date",
        "currency",
        "items",
        "subtotal",
        "tax_rate_percent",
        "tax",
        "total",
    ],
}

PROMPT = """Read this invoice image and copy its fields into JSON.
Rules:
- Copy every value exactly as printed. Do not calculate, fix or fill in anything.
- Numbers: plain numbers without currency symbols or thousands separators (1,23,456.50 -> 123456.5).
- One entry in "items" per printed line item, top to bottom.
- currency: ISO code (INR for ₹ or Rs).
- date: exactly as printed.
- Use null for any field that is not printed or not readable."""


def sample_image(sample_id: str) -> bytes:
    if sample_id not in SAMPLES:
        raise KeyError(sample_id)
    return (SAMPLES_DIR / f"{sample_id}.png").read_bytes()


def decode_upload(data_b64: str) -> bytes:
    """Base64 (optionally a data: URL) -> image bytes. Only PNG, JPEG and WebP, at most 3 MB."""
    data_b64 = re.sub(r"^data:image/[a-z]+;base64,", "", data_b64.strip())
    if len(data_b64) > MAX_IMAGE_BYTES * 4 // 3 + 8:
        raise ValueError("too large")
    raw = base64.b64decode(data_b64, validate=True)
    if len(raw) > MAX_IMAGE_BYTES:
        raise ValueError("too large")
    if not (
        raw.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff"))
        or (raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")
    ):
        raise ValueError("not an image")
    return raw


def _num(v: object) -> float | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, int | float):
        return float(v)
    if isinstance(v, str):  # models sometimes keep the formatting despite the prompt
        cleaned = re.sub(r"[^\d.\-]", "", v)
        try:
            return float(cleaned) if cleaned else None
        except ValueError:
            return None
    return None


def clean(data: dict) -> dict:
    items = []
    for it in data.get("items") or []:
        if not isinstance(it, dict) or not str(it.get("description") or "").strip():
            continue
        items.append(
            {
                "description": str(it["description"]).strip(),
                "quantity": _num(it.get("quantity")),
                "unit_price": _num(it.get("unit_price")),
                "amount": _num(it.get("amount")),
            }
        )
    return {
        "vendor": str(data.get("vendor") or "").strip(),
        "invoice_number": (str(data["invoice_number"]).strip() or None)
        if data.get("invoice_number")
        else None,
        "date": (str(data["date"]).strip() or None) if data.get("date") else None,
        "currency": (str(data["currency"]).strip().upper() or None)
        if data.get("currency")
        else None,
        "items": items,
        **{
            k: _num(data.get(k))
            for k in ("subtotal", "tax_rate_percent", "tax", "total")
        },
    }


DATE_FORMATS = (
    "%d %b %Y",
    "%d %B %Y",
    "%d/%m/%Y",
    "%d-%m-%Y",
    "%d.%m.%Y",
    "%Y-%m-%d",
    "%b %d, %Y",
    "%B %d, %Y",
    "%d-%b-%Y",
    "%d/%m/%y",
)


def parse_date(text: str | None) -> date | None:
    if not text:
        return None
    t = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", text.strip())
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(t, fmt).date()
        except ValueError:
            continue
    return None


def _close(a: float, b: float) -> bool:
    return abs(a - b) <= TOLERANCE


def _money(n: float) -> str:
    return f"{n:,.2f}"


def checks(inv: dict) -> list[dict]:
    """Each check: {id, label, ok (True/False/None = couldn't check), detail, expected?}."""
    out: list[dict] = []
    amounts: list[float] = []
    for i, it in enumerate(inv["items"], 1):
        q, p, a = it["quantity"], it["unit_price"], it["amount"]
        label = f"Line {i}: {it['description'][:40]}"
        if a is not None:
            amounts.append(a)
        if None in (q, p, a):
            out.append(
                {
                    "id": f"line-{i}",
                    "label": label,
                    "ok": None,
                    "detail": "Quantity, rate or amount not readable",
                }
            )
            continue
        want = round(q * p, 2)
        ok = _close(want, a)
        out.append(
            {
                "id": f"line-{i}",
                "label": label,
                "ok": ok,
                "detail": f"{q:g} × {_money(p)} = {_money(want)}"
                + ("" if ok else f", but the invoice says {_money(a)}"),
                **({} if ok else {"field": f"items.{i - 1}.amount", "expected": want}),
            }
        )

    sub = inv["subtotal"]
    if amounts and sub is not None and len(amounts) == len(inv["items"]):
        want = round(sum(amounts), 2)
        ok = _close(want, sub)
        out.append(
            {
                "id": "subtotal",
                "label": "Subtotal",
                "ok": ok,
                "detail": f"Printed line amounts add up to {_money(want)}"
                + ("" if ok else f", but the subtotal says {_money(sub)}"),
                **({} if ok else {"field": "subtotal", "expected": want}),
            }
        )
    else:
        out.append(
            {
                "id": "subtotal",
                "label": "Subtotal",
                "ok": None,
                "detail": "Subtotal or a line amount not readable",
            }
        )

    rate, tax = inv["tax_rate_percent"], inv["tax"]
    if None not in (sub, rate, tax):
        want = round(sub * rate / 100, 2)
        ok = _close(want, tax)
        out.append(
            {
                "id": "tax",
                "label": f"Tax at {rate:g}%",
                "ok": ok,
                "detail": f"{rate:g}% of {_money(sub)} = {_money(want)}"
                + ("" if ok else f", but the invoice says {_money(tax)}"),
                **({} if ok else {"field": "tax", "expected": want}),
            }
        )
    elif tax is not None or rate is not None:
        out.append(
            {
                "id": "tax",
                "label": "Tax",
                "ok": None,
                "detail": "Tax rate or amount not readable",
            }
        )

    total = inv["total"]
    if None not in (sub, total):
        want = round(sub + (tax or 0), 2)
        ok = _close(want, total)
        out.append(
            {
                "id": "total",
                "label": "Grand total",
                "ok": ok,
                "detail": f"{_money(sub)} + {_money(tax or 0)} tax = {_money(want)}"
                + ("" if ok else f", but the total says {_money(total)}"),
                **({} if ok else {"field": "total", "expected": want}),
            }
        )
    else:
        out.append(
            {
                "id": "total",
                "label": "Grand total",
                "ok": None,
                "detail": "Total not readable",
            }
        )

    d = parse_date(inv["date"])
    if inv["date"]:
        out.append(
            {
                "id": "date",
                "label": "Date",
                "ok": d is not None,
                "detail": f"Read as {d.isoformat()}"
                if d
                else f"Couldn't read '{inv['date']}' as a date",
            }
        )
    return out


def corrected_total(inv: dict) -> float | None:
    """What the bill should come to if every printed line is computed correctly."""
    lines = [
        it["quantity"] * it["unit_price"]
        for it in inv["items"]
        if it["quantity"] is not None and it["unit_price"] is not None
    ]
    if not lines or len(lines) != len(inv["items"]):
        return None
    sub = sum(lines)
    rate = inv["tax_rate_percent"]
    return round(sub + (sub * rate / 100 if rate is not None else (inv["tax"] or 0)), 2)


def summary(inv: dict, results: list[dict]) -> dict:
    failed = [c for c in results if c["ok"] is False]
    unknown = [c for c in results if c["ok"] is None]
    out = {
        "passed": sum(1 for c in results if c["ok"]),
        "failed": len(failed),
        "unchecked": len(unknown),
    }
    if failed and inv["total"] is not None:
        fixed = corrected_total(inv)
        if fixed is not None and not _close(fixed, inv["total"]):
            out["corrected_total"] = fixed
            out["difference"] = round(inv["total"] - fixed, 2)
    return out


def info() -> dict:
    return {
        "samples": [{"id": k, **v} for k, v in SAMPLES.items()],
        "max_image_mb": MAX_IMAGE_BYTES // (1024 * 1024),
    }


def sample_path(sample_id: str) -> Path:
    if sample_id not in SAMPLES:
        raise KeyError(sample_id)
    return SAMPLES_DIR / f"{sample_id}.png"
