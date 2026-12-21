"""Render the Vision Lab's sample invoices to PNG (fictional vendors, marked as samples).

Usage: uv run python lab_vision/make_samples.py
Re-run only when the invoice data below changes; the PNGs are committed.
"""

from __future__ import annotations

import asyncio
from pathlib import Path

from playwright.async_api import async_playwright

OUT = Path(__file__).with_name("samples")


def inr(n: float) -> str:
    """Indian digit grouping: 1,23,456.00"""
    whole, frac = f"{n:.2f}".split(".")
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return ",".join([*groups, tail]) + "." + frac


INVOICES = {
    "office": {
        "vendor": "Saffron Lane Stationers",
        "address": "14 Residency Road, Bengaluru 560025",
        "number": "SLS/2026/0417",
        "date": "12 Nov 2026",
        "bill_to": "Acme Analytics Pvt Ltd (fictional)",
        "items": [
            ("A4 copier paper, 500 sheets", 10, 289.00),
            ("Gel pens, box of 20", 4, 360.00),
            ("Whiteboard markers, set of 8", 3, 415.00),
            ("Spiral notebooks A5", 25, 68.00),
        ],
        "tax_rate": 18,
        "style": "clean",
    },
    "hardware": {
        "vendor": "Bluefin Hardware Co.",
        "address": "Shop 7, MG Market, Pune 411001",
        "number": "BH-88213",
        "date": "03/12/2026",
        "bill_to": "Cash sale",
        "items": [
            ("PVC pipe 1 inch, 3 m", 6, 245.00),
            ("Ball valve brass 1 inch", 2, 520.00),
            ("Teflon tape", 5, 30.00),
        ],
        "tax_rate": 18,
        "style": "photo",
    },
    "print": {
        "vendor": "Lotus Print Studio",
        "address": "2nd Floor, 9 Park Street, Kolkata 700016",
        "number": "LPS-1093",
        "date": "28 Oct 2026",
        "bill_to": "Riverbend Cafe (fictional)",
        "items": [
            ("Menu cards, 300 gsm, laminated", 40, 85.00),
            ("Flex banner 6 x 3 ft", 3, 450.00),
            ("Visiting cards, box of 100", 5, 320.00),
        ],
        "tax_rate": 12,
        "style": "clean",
        # the vendor's own slip: 3 x 450 printed as 1,530 instead of 1,350; totals follow the slip
        "typo": {1: 1530.00},
    },
}


def html(inv: dict) -> str:
    rows, subtotal = [], 0.0
    for i, (desc, qty, price) in enumerate(inv["items"]):
        amount = inv.get("typo", {}).get(i, qty * price)
        subtotal += amount
        rows.append(
            f"<tr><td>{desc}</td><td class=n>{qty}</td><td class=n>{inr(price)}</td><td class=n>{inr(amount)}</td></tr>"
        )
    tax = round(subtotal * inv["tax_rate"] / 100, 2)
    photo = inv["style"] == "photo"
    return f"""<!doctype html><html><head><meta charset=utf-8><style>
body {{ margin:0; background:{"#cfc8bb" if photo else "#fff"}; font-family: 'Segoe UI', Arial, sans-serif; color:#1f2328 }}
.sheet {{ width:720px; margin:{"40px auto" if photo else "0 auto"}; background:#fff; padding:44px 48px;
  {"transform: rotate(-2.2deg); box-shadow: 0 10px 30px rgba(0,0,0,.35); filter: blur(.35px) contrast(.92);" if photo else ""} }}
h1 {{ margin:0; font-size:26px }} .muted {{ color:#57606a; font-size:13px }}
.top {{ display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #1f2328; padding-bottom:14px }}
.meta {{ text-align:right; font-size:14px; line-height:1.6 }}
table {{ width:100%; border-collapse:collapse; margin-top:22px; font-size:14px }}
th {{ text-align:left; border-bottom:1px solid #8c959f; padding:8px 4px; font-weight:600 }}
td {{ padding:8px 4px; border-bottom:1px solid #eaeef2 }} .n {{ text-align:right; font-variant-numeric: tabular-nums }}
.totals {{ margin-left:auto; width:300px; margin-top:16px; font-size:14px }}
.totals div {{ display:flex; justify-content:space-between; padding:4px 0 }}
.grand {{ border-top:2px solid #1f2328; font-weight:700; font-size:16px; margin-top:4px; padding-top:8px !important }}
.foot {{ margin-top:30px; font-size:11px; color:#8c959f; text-align:center }}
</style></head><body><div class=sheet>
<div class=top><div><h1>{inv["vendor"]}</h1><div class=muted>{inv["address"]}</div></div>
<div class=meta><b>TAX INVOICE</b><br>Invoice no: {inv["number"]}<br>Date: {inv["date"]}</div></div>
<p style="font-size:14px;margin:18px 0 0"><span class=muted>Bill to:</span> {inv["bill_to"]}</p>
<table><tr><th>Description</th><th class=n>Qty</th><th class=n>Rate (₹)</th><th class=n>Amount (₹)</th></tr>{"".join(rows)}</table>
<div class=totals><div><span>Subtotal</span><span>₹ {inr(subtotal)}</span></div>
<div><span>GST @ {inv["tax_rate"]}%</span><span>₹ {inr(tax)}</span></div>
<div class=grand><span>Total</span><span>₹ {inr(subtotal + tax)}</span></div></div>
<div class=foot>Sample invoice for a portfolio demo. Fictional vendor and customer.</div>
</div></body></html>"""


async def main() -> None:
    OUT.mkdir(exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome")
        page = await browser.new_page(
            viewport={"width": 820, "height": 600}, device_scale_factor=1.5
        )
        for name, inv in INVOICES.items():
            await page.set_content(html(inv))
            target = (
                page.locator("body")
                if inv["style"] == "photo"
                else page.locator(".sheet")
            )
            await target.screenshot(path=str(OUT / f"{name}.png"))
            print("wrote", name)
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
