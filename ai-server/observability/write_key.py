"""Copy GATEWAY_KEY from ai-server/.env into observability/secrets/gateway_key for Prometheus.

The secrets folder is gitignored. The key is never printed.
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
key = next(
    (
        line.split("=", 1)[1].strip().strip('"').strip("'")
        for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines()
        if line.startswith("GATEWAY_KEY=")
    ),
    "",
)
if not key:
    raise SystemExit("GATEWAY_KEY is not set in ai-server/.env")
out = Path(__file__).with_name("secrets") / "gateway_key"
out.parent.mkdir(exist_ok=True)
out.write_text(key, encoding="utf-8", newline="")
print(f"wrote {out.relative_to(ROOT)} ({len(key)} characters)")
