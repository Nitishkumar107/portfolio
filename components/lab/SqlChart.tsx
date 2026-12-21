"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SqlChart as Chart, SqlResult } from "@/lib/ai/gateway";

const MONEY =
  /revenue|spend|sales|profit|cost|amount|price|value|income|gmv|aov/i;
const RATIO = /rate|share|margin|ratio|pct|percent/i;
const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);

/** Indian digit grouping: 1234567 -> 12,34,567 */
export const indian = (n: number) =>
  Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

export function formatValue(column: string, v: unknown, compact = false) {
  if (typeof v !== "number") return v == null ? "–" : String(v);
  if (RATIO.test(column) && Math.abs(v) <= 1) return `${(v * 100).toFixed(1)}%`;
  if (MONEY.test(column)) {
    // compact: axis ticks (₹1.2 Cr, ₹80 L, ₹45k); otherwise the exact amount with Indian grouping
    if (compact) {
      const a = Math.abs(v);
      if (a >= 1e7) return `₹${+(v / 1e7).toFixed(2)} Cr`;
      if (a >= 1e5) return `₹${+(v / 1e5).toFixed(a >= 1e6 ? 0 : 1)} L`;
      if (a >= 1e3) return `₹${(v / 1e3).toFixed(0)}k`;
    }
    return `₹${indian(v)}`;
  }
  return Number.isInteger(v)
    ? indian(v)
    : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

const label = (s: string) => s.replace(/_/g, " ");

/** Long rows -> one row per x with a key per series value (for grouped bars and multi-lines). */
function pivot(result: SqlResult, chart: Extract<Chart, { x: string }>) {
  const xi = result.columns.indexOf(chart.x);
  if (!chart.series) {
    const ys = chart.y.map((y) => result.columns.indexOf(y));
    return {
      data: result.rows.map((r) =>
        Object.fromEntries([
          [chart.x, r[xi]],
          ...chart.y.map((y, k) => [y, r[ys[k]]]),
        ]),
      ),
      keys: chart.y,
    };
  }
  const si = result.columns.indexOf(chart.series);
  const yi = result.columns.indexOf(chart.y[0]);
  const keys: string[] = [];
  const byX = new Map<string, Record<string, unknown>>();
  for (const r of result.rows) {
    const x = String(r[xi]);
    const s = String(r[si]);
    if (!keys.includes(s)) keys.push(s);
    const row = byX.get(x) ?? { [chart.x]: r[xi] };
    row[s] = r[yi];
    byX.set(x, row);
  }
  const data = [...byX.values()];
  if (/^\d{4}/.test(String(data[0]?.[chart.x])))
    data.sort((a, b) => String(a[chart.x]).localeCompare(String(b[chart.x])));
  return { data, keys };
}

const axisProps = {
  stroke: "var(--muted-foreground)",
  fontSize: 12,
  tickLine: false,
  axisLine: false,
} as const;

const tooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--popover-foreground)", fontWeight: 600 },
  itemStyle: { color: "var(--popover-foreground)" },
  cursor: { fill: "var(--muted)", opacity: 0.4 },
};

export function SqlChart({
  result,
  chart,
}: {
  result: SqlResult;
  chart: Chart;
}) {
  if (chart.type === "none") return null;
  const { data, keys } = pivot(result, chart);
  const valueCol = chart.y[0];
  const fmt = (v: unknown) => formatValue(valueCol, v, true);
  const tip = (v: unknown, name: unknown) =>
    [
      formatValue(valueCol, v),
      chart.series ? String(name) : label(String(name)),
    ] as [string, string];
  const multi = keys.length > 1;
  const legend = multi ? (
    <Legend
      formatter={(v) => (
        <span className="text-xs text-foreground">
          {chart.series ? v : label(String(v))}
        </span>
      )}
    />
  ) : null;
  // Ranked categories read best as horizontal bars: names stay legible at any width.
  const horizontal =
    chart.type === "bar" &&
    keys.length === 1 &&
    !/^\d{4}/.test(String(data[0]?.[chart.x]));
  const height = horizontal ? Math.max(180, data.length * 36 + 40) : 320;
  const ariaLabel = `${chart.type} chart of ${label(valueCol)} by ${label(chart.x)}${chart.series ? ` and ${label(chart.series)}` : ""}`;

  return (
    <div
      className="w-full"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    >
      <ResponsiveContainer width="100%" height="100%">
        {chart.type === "pie" ? (
          <PieChart>
            <Pie
              data={data}
              dataKey={keys[0]}
              nameKey={chart.x}
              innerRadius="55%"
              outerRadius="85%"
              paddingAngle={1}
              stroke="var(--background)"
              strokeWidth={2}
              label={({ name, percent }) =>
                `${name} ${((percent ?? 0) * 100).toFixed(0)}%`
              }
              labelLine={false}
              fontSize={12}
            >
              {data.map((d, i) => (
                <Cell
                  key={String(d[chart.x])}
                  fill={SERIES[i % SERIES.length]}
                />
              ))}
            </Pie>
            <Tooltip
              {...tooltipStyle}
              formatter={(v) => formatValue(valueCol, v)}
            />
          </PieChart>
        ) : chart.type === "line" ? (
          <LineChart
            data={data}
            margin={{ top: 8, right: 16, left: 8, bottom: 0 }}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeOpacity={0.6}
              vertical={false}
            />
            <XAxis dataKey={chart.x} {...axisProps} minTickGap={16} />
            <YAxis {...axisProps} tickFormatter={fmt} width={72} />
            <Tooltip
              {...tooltipStyle}
              cursor={{
                stroke: "var(--muted-foreground)",
                strokeDasharray: "3 3",
              }}
              formatter={tip}
            />
            {legend}
            {keys.map((k, i) => (
              <Line
                key={k}
                dataKey={k}
                stroke={SERIES[i]}
                strokeWidth={2}
                dot={
                  data.length <= 24
                    ? { r: 3, strokeWidth: 0, fill: SERIES[i] }
                    : false
                }
                activeDot={{
                  r: 5,
                  stroke: "var(--background)",
                  strokeWidth: 2,
                }}
                connectNulls
              />
            ))}
          </LineChart>
        ) : horizontal ? (
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeOpacity={0.6}
              horizontal={false}
            />
            <XAxis type="number" {...axisProps} tickFormatter={fmt} />
            <YAxis
              type="category"
              dataKey={chart.x}
              {...axisProps}
              width={120}
              interval={0}
              tickFormatter={(v: string) =>
                String(v).length > 18 ? `${String(v).slice(0, 17)}…` : v
              }
            />
            <Tooltip {...tooltipStyle} formatter={tip} />
            <Bar
              dataKey={keys[0]}
              fill={SERIES[0]}
              radius={[0, 4, 4, 0]}
              maxBarSize={24}
            />
          </BarChart>
        ) : (
          <BarChart
            data={data}
            margin={{ top: 8, right: 16, left: 8, bottom: 0 }}
            barGap={2}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeOpacity={0.6}
              vertical={false}
            />
            <XAxis
              dataKey={chart.x}
              {...axisProps}
              interval={0}
              angle={data.length > 6 ? -30 : 0}
              textAnchor={data.length > 6 ? "end" : "middle"}
              height={data.length > 6 ? 70 : 30}
            />
            <YAxis {...axisProps} tickFormatter={fmt} width={72} />
            <Tooltip {...tooltipStyle} formatter={tip} />
            {legend}
            {keys.map((k, i) => (
              <Bar
                key={k}
                dataKey={k}
                fill={SERIES[i]}
                radius={[4, 4, 0, 0]}
                maxBarSize={48}
              />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
