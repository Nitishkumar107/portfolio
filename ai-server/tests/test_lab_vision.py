"""Vision Lab: code, not the model, decides whether an invoice adds up."""

import base64

import pytest

from gateway import lab_vision as lv


def invoice(**kw):
    base = {
        "vendor": "Lotus Print Studio",
        "invoice_number": "LPS-1093",
        "date": "28 Oct 2026",
        "currency": "INR",
        "items": [
            {"description": "Menu cards", "quantity": 40, "unit_price": 85, "amount": 3400},
            {"description": "Flex banner", "quantity": 3, "unit_price": 450, "amount": 1350},
            {"description": "Visiting cards", "quantity": 5, "unit_price": 320, "amount": 1600},
        ],
        "subtotal": 6350,
        "tax_rate_percent": 12,
        "tax": 762,
        "total": 7112,
    }
    return lv.clean({**base, **kw})


def by_id(results):
    return {c["id"]: c for c in results}


def test_correct_invoice_passes_every_check():
    inv = invoice()
    results = lv.checks(inv)
    assert all(c["ok"] for c in results), results
    assert lv.summary(inv, results) == {"passed": 7, "failed": 0, "unchecked": 0}


def test_vendor_line_slip_is_caught_with_the_right_numbers():
    items = invoice()["items"]
    items[1]["amount"] = 1530  # what the print-shop sample really says
    inv = invoice(items=items, subtotal=6530, tax=783.6, total=7313.6)
    results = by_id(lv.checks(inv))
    assert results["line-2"]["ok"] is False and results["line-2"]["expected"] == 1350
    assert "but the invoice says 1,530.00" in results["line-2"]["detail"]
    # the rest is consistent with the slip, so only line 2 fails
    assert [k for k, c in results.items() if c["ok"] is False] == ["line-2"]
    s = lv.summary(inv, list(results.values()))
    assert s["corrected_total"] == 7112.0 and s["difference"] == pytest.approx(201.6)


def test_wrong_tax_and_total_are_reported():
    # tax overcharged, total consistent with the wrong tax: only the tax line fails
    results = by_id(lv.checks(invoice(tax=800, total=7150)))
    assert results["tax"]["ok"] is False and results["tax"]["expected"] == 762
    assert results["total"]["ok"] is True
    # total that matches nothing
    results = by_id(lv.checks(invoice(total=7200)))
    assert results["total"]["ok"] is False and results["total"]["expected"] == 7112


def test_unreadable_values_are_unchecked_not_failed():
    items = invoice()["items"]
    items[0]["quantity"] = None
    results = by_id(lv.checks(invoice(items=items, tax_rate_percent=None)))
    assert results["line-1"]["ok"] is None
    assert results["tax"]["ok"] is None


def test_clean_parses_formatted_numbers_and_drops_empty_lines():
    inv = lv.clean(
        {
            "vendor": " Bluefin ",
            "items": [{"description": "Pipe", "quantity": "6", "unit_price": "₹ 245.00", "amount": "1,470.00"}, {"description": ""}],
            "subtotal": "1,23,456.50",
            "currency": "inr",
        }
    )
    assert inv["vendor"] == "Bluefin" and inv["currency"] == "INR"
    assert inv["items"] == [{"description": "Pipe", "quantity": 6.0, "unit_price": 245.0, "amount": 1470.0}]
    assert inv["subtotal"] == 123456.5 and inv["total"] is None


@pytest.mark.parametrize(("text", "iso"), [("28 Oct 2026", "2026-10-28"), ("03/12/2026", "2026-12-03"), ("1st March 2026", "2026-03-01")])
def test_dates(text, iso):
    assert lv.parse_date(text).isoformat() == iso


def test_uploads_must_be_small_images():
    png = lv.sample_image("office")
    assert lv.decode_upload(base64.b64encode(png).decode()) == png
    assert lv.decode_upload("data:image/png;base64," + base64.b64encode(png).decode()) == png
    with pytest.raises(ValueError):
        lv.decode_upload(base64.b64encode(b"<svg onload=alert(1)>").decode())
    with pytest.raises(ValueError):
        lv.decode_upload(base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * (3 * 1024 * 1024)).decode())
    with pytest.raises(ValueError):
        lv.decode_upload("not base64!")


def test_samples_exist():
    for s in lv.info()["samples"]:
        assert lv.sample_path(s["id"]).stat().st_size > 10_000
    with pytest.raises(KeyError):
        lv.sample_path("../.env")
