"use client";

import {
  ArrowLeftRight,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleX,
  Download,
  FileImage,
  Loader2,
  ScanText,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import type { InvoiceCheck, VisionEvent, VisionInfo } from "@/lib/ai/gateway";

type Result = Extract<VisionEvent, { type: "result" }>;
type Swap =
  | { status: "loading"; unload: string; load: string }
  | { status: "done"; seconds: number; hold_s: number }
  | { status: "skipped" };

const MAX_SIDE = 1600;

/** Shrink in the browser before upload: faster to send, fewer image tokens, same text. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can't prepare this image");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.88);
}

function money(n: number | null | undefined, currency: string | null) {
  if (n == null) return "—";
  const s = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
  return currency === "INR" ? `₹${s}` : currency ? `${s} ${currency}` : s;
}

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

function CheckIcon({ ok }: { ok: boolean | null }) {
  if (ok === true)
    return (
      <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
    );
  if (ok === false)
    return (
      <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
    );
  return (
    <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
  );
}

export function VisionLab({ info }: { info: VisionInfo }) {
  const [sample, setSample] = useState<string | null>(
    info.samples[0]?.id ?? null,
  );
  const [upload, setUpload] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [swap, setSwap] = useState<Swap | null>(null);
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState(info.swap.mode);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const image = upload ?? (sample ? `/api/lab/vision/sample/${sample}` : null);
  const holdMin = Math.round(info.swap.hold_s / 60);

  async function pickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError("Use a PNG, JPEG or WebP image.");
      return;
    }
    try {
      const data = await shrink(file);
      if (data.length > 4_000_000) {
        setError("That image is too large even after shrinking it.");
        return;
      }
      setUpload(data);
      setSample(null);
      setResult(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that image");
    }
  }

  async function run() {
    if (running || (!sample && !upload)) return;
    setRunning(true);
    setSwap(null);
    setReading(false);
    setResult(null);
    setError(null);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const res = await fetch("/api/lab/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(upload ? { image: upload } : { sample }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Something went wrong");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as VisionEvent;
          if (event.type === "start") {
            if (event.mode === "vision") setSwap({ status: "skipped" });
          } else if (event.type === "swap") {
            const { type: _t, ...rest } = event;
            setSwap(rest as Swap);
            if (event.status === "done") setMode("vision");
          } else if (event.type === "reading") setReading(true);
          else if (event.type === "result") {
            setReading(false);
            setMode("vision");
            setResult(event);
          } else if (event.type === "error")
            throw new Error(
              event.error === "busy"
                ? "My GPU is busy with other visitors. Please try again in a minute."
                : "Reading the invoice failed. Please try again.",
            );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setRunning(false);
      setReading(false);
    }
  }

  const inv = result?.invoice;
  const badFields = new Map<string, InvoiceCheck>(
    (result?.checks ?? [])
      .filter((c) => c.ok === false && c.field)
      .map((c) => [c.field as string, c]),
  );
  const bad = (field: string) =>
    badFields.has(field)
      ? "bg-red-500/10 text-red-700 dark:text-red-300 font-medium"
      : "";

  function exportCsv() {
    if (!inv) return;
    const rows = [
      [
        "vendor",
        "invoice_number",
        "date",
        "description",
        "quantity",
        "unit_price",
        "amount",
      ],
      ...inv.items.map((it) => [
        inv.vendor,
        inv.invoice_number,
        inv.date,
        it.description,
        it.quantity,
        it.unit_price,
        it.amount,
      ]),
    ];
    download(
      `${inv.invoice_number || "invoice"}.csv`,
      "text/csv",
      rows.map((r) => r.map(csvCell).join(",")).join("\n"),
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <p className="text-sm font-medium">1. Pick an invoice</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {info.samples.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSample(s.id);
                setUpload(null);
                setResult(null);
              }}
              disabled={running}
              aria-pressed={sample === s.id && !upload}
              className={`overflow-hidden rounded-xl border text-left transition disabled:opacity-60 ${sample === s.id && !upload ? "border-primary ring-2 ring-primary/20" : "hover:border-primary/60"}`}
            >
              {/* biome-ignore lint/performance/noImgElement: proxied gateway image, sized by CSS */}
              <img
                src={`/api/lab/vision/sample/${s.id}`}
                alt={`${s.title} sample invoice`}
                className="h-28 w-full border-b bg-white object-cover object-top"
                loading="lazy"
              />
              <span className="block px-3 pt-2 font-medium">{s.title}</span>
              <span className="block px-3 pb-3 text-sm text-muted-foreground">
                {s.note}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={running}
            aria-pressed={!!upload}
            className={`flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center transition disabled:opacity-60 ${upload ? "border-primary ring-2 ring-primary/20" : "hover:border-primary/60"}`}
          >
            <Upload className="h-5 w-5 text-primary" />
            <span className="font-medium">
              {upload ? "Your invoice" : "Use your own"}
            </span>
            <span className="text-sm text-muted-foreground">
              PNG, JPEG or WebP. Read in memory on my GPU, never stored.
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              void pickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={run}
            disabled={running || (!sample && !upload)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ScanText className="h-4 w-4" />
            )}
            Read the invoice
          </button>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <ArrowLeftRight className="h-4 w-4" />
            {mode === "vision"
              ? `Vision model loaded: no swap needed. Site chat is on ${info.swap.vision} for now.`
              : `Site chat is on ${info.swap.standard}. Reading swaps in ${info.swap.vision}.`}
          </p>
        </div>
        {error && (
          <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </section>

      <div ref={resultsRef} className="scroll-mt-24 space-y-6">
        {(running || result) && (
          <section className="space-y-2">
            <p className="text-sm font-medium">2. What the GPU is doing</p>
            <ol className="space-y-2 text-sm" aria-live="polite">
              <li className="flex gap-3 rounded-xl border p-3">
                {swap === null || swap.status === "loading" ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" />
                ) : (
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                <div>
                  <p className="font-medium">
                    {swap?.status === "loading"
                      ? `Swapping models: unloading ${swap.unload}, loading ${swap.load}`
                      : swap?.status === "done"
                        ? `Swapped models in ${swap.seconds} s`
                        : swap?.status === "skipped"
                          ? "Vision model already in VRAM: no swap"
                          : "Checking which model is loaded"}
                  </p>
                  <p className="text-muted-foreground">
                    {swap?.status === "loading"
                      ? "Waits for any answer in progress to finish first, so no visitor is cut off. Both models don't fit in 16 GB at once."
                      : swap?.status === "done" || swap?.status === "skipped"
                        ? `Site chat answers on the 8B vision model meanwhile. The 14B comes back after ${holdMin} min without vision use.`
                        : ""}
                  </p>
                </div>
              </li>
              {(reading || result) && (
                <li className="flex gap-3 rounded-xl border p-3">
                  {result ? (
                    <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" />
                  )}
                  <div>
                    <p className="font-medium">
                      {result
                        ? `Read in ${result.read_s} s by ${result.model}`
                        : "Reading the image"}
                    </p>
                    <p className="text-muted-foreground">
                      The model only copies what is printed, into a fixed JSON
                      schema. It doesn't do any maths.
                    </p>
                  </div>
                </li>
              )}
              {result && (
                <li className="flex gap-3 rounded-xl border p-3">
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="font-medium">
                      Checked {result.checks.length} things in code
                    </p>
                    <p className="text-muted-foreground">
                      Every line, the subtotal, the tax at the printed rate, the
                      total and the date.
                    </p>
                  </div>
                </li>
              )}
            </ol>
          </section>
        )}

        {result && inv && (
          <section className="space-y-4">
            <p className="text-sm font-medium">3. Result</p>
            <div
              className={`rounded-2xl border p-4 ${result.summary.failed ? "border-red-500/40 bg-red-500/10" : "border-emerald-500/40 bg-emerald-500/10"}`}
            >
              <p className="font-semibold">
                {result.summary.failed
                  ? `${result.summary.failed} problem${result.summary.failed > 1 ? "s" : ""} found on this invoice`
                  : `All ${result.summary.passed} checks pass`}
                {result.summary.unchecked
                  ? ` (${result.summary.unchecked} couldn't be checked)`
                  : ""}
              </p>
              {result.summary.corrected_total != null &&
                result.summary.difference != null && (
                  <p className="mt-1 text-sm">
                    Corrected total{" "}
                    <b>{money(result.summary.corrected_total, inv.currency)}</b>
                    : the invoice{" "}
                    {result.summary.difference > 0
                      ? "overcharges"
                      : "undercharges"}{" "}
                    by{" "}
                    <b>
                      {money(Math.abs(result.summary.difference), inv.currency)}
                    </b>
                    .
                  </p>
                )}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-2">
                {image && (
                  // biome-ignore lint/performance/noImgElement: data URL or proxied image
                  <img
                    src={image}
                    alt="The invoice that was read"
                    className="w-full rounded-xl border bg-white"
                  />
                )}
              </div>

              <div className="space-y-5">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Vendor</dt>
                  <dd className="font-medium">{inv.vendor || "—"}</dd>
                  <dt className="text-muted-foreground">Invoice no.</dt>
                  <dd>{inv.invoice_number ?? "—"}</dd>
                  <dt className="text-muted-foreground">Date</dt>
                  <dd>{inv.date ?? "—"}</dd>
                  <dt className="text-muted-foreground">Currency</dt>
                  <dd>{inv.currency ?? "—"}</dd>
                </dl>

                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="px-3 py-2 font-medium">Item</th>
                        <th className="px-3 py-2 text-right font-medium">
                          Qty
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          Rate
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {inv.items.map((it, i) => (
                        <tr
                          // biome-ignore lint/suspicious/noArrayIndexKey: lines have no id and never reorder
                          key={i}
                          className="border-t"
                        >
                          <td className="px-3 py-2">{it.description}</td>
                          <td className="px-3 py-2 text-right">
                            {it.quantity ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {money(it.unit_price, inv.currency)}
                          </td>
                          <td
                            className={`px-3 py-2 text-right ${bad(`items.${i}.amount`)}`}
                          >
                            {money(it.amount, inv.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="tabular-nums">
                      {(
                        [
                          ["Subtotal", "subtotal", inv.subtotal],
                          [
                            `Tax${inv.tax_rate_percent != null ? ` @ ${inv.tax_rate_percent}%` : ""}`,
                            "tax",
                            inv.tax,
                          ],
                          ["Total", "total", inv.total],
                        ] as const
                      ).map(([label, field, value]) => (
                        <tr key={field} className="border-t">
                          <td
                            colSpan={3}
                            className="px-3 py-2 text-right text-muted-foreground"
                          >
                            {label}
                          </td>
                          <td
                            className={`px-3 py-2 text-right ${field === "total" ? "font-semibold" : ""} ${bad(field)}`}
                          >
                            {money(value, inv.currency)}
                          </td>
                        </tr>
                      ))}
                    </tfoot>
                  </table>
                </div>

                <ul className="space-y-2 text-sm">
                  {result.checks.map((c) => (
                    <li key={c.id} className="flex gap-2">
                      <CheckIcon ok={c.ok} />
                      <span>
                        <span className="font-medium">{c.label}:</span>{" "}
                        <span className="text-muted-foreground">
                          {c.detail}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      download(
                        `${inv.invoice_number || "invoice"}.json`,
                        "application/json",
                        JSON.stringify(
                          { invoice: inv, checks: result.checks },
                          null,
                          2,
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm hover:border-primary/60"
                  >
                    <Download className="h-4 w-4" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm hover:border-primary/60"
                  >
                    <Download className="h-4 w-4" /> CSV
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {!running && !result && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {image ? (
              <FileImage className="h-4 w-4" />
            ) : (
              <CircleDashed className="h-4 w-4" />
            )}
            {upload
              ? "Your image is ready. Press Read the invoice."
              : "Pick a sample or upload your own, then press Read the invoice."}
          </p>
        )}
      </div>
    </div>
  );
}
