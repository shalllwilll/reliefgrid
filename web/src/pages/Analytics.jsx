import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import { Table2, ChartColumn } from "lucide-react";
import { PRIORITIES, PRIORITY } from "../lib/priority.js";
import { clock, fmt, cx } from "../lib/format.js";
import { CountUp } from "../components/ui.jsx";

const AXIS = { stroke: "#2f3440", tick: { fill: "#9aa1ab", fontSize: 11, fontFamily: "JetBrains Mono Variable" }, tickLine: false };
const GRID = { stroke: "#22262f", strokeDasharray: "0", vertical: false };

function Tip({ active, payload, label, labelFormat = (l) => l, unit = "" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line-strong bg-ink-850 px-3 py-2 text-xs shadow-[0_12px_30px_-12px_rgba(0,0,0,0.9)]">
      <p className="mb-1 text-muted">{labelFormat(label)}</p>
      {payload.slice().reverse().map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2">
          <span className="size-2 rounded-sm" style={{ background: p.color || p.fill }} />
          <span className="text-muted">{p.name}</span>
          <span className="num ml-auto pl-4 text-fg">{fmt(p.value)}{unit}</span>
        </p>
      ))}
    </div>
  );
}

function Card({ title, note, rows, cols, children, className, legend }) {
  const [table, setTable] = useState(false);
  return (
    <section className={cx("panel flex flex-col p-4", className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold">{title}</h2>
          {note ? <p className="mt-0.5 text-xs text-faint">{note}</p> : null}
        </div>
        {rows ? (
          <button onClick={() => setTable((v) => !v)} className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-faint hover:bg-ink-750 hover:text-fg" aria-pressed={table}>
            {table ? <ChartColumn className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}{table ? "Chart" : "Table"}
          </button>
        ) : null}
      </div>
      {legend && !table ? <div className="mb-2 flex flex-wrap gap-3 text-xs text-muted">{legend}</div> : null}
      {table ? (
        <div className="max-h-[260px] overflow-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="sticky top-0 bg-ink-800 text-faint"><tr>{cols.map((c) => <th key={c} className="py-1.5 pr-3 font-medium">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((v, j) => <td key={j} className={cx("py-1.5 pr-3", j ? "num text-fg" : "text-muted")}>{v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <div className="min-h-0 flex-1">{children}</div>}
    </section>
  );
}

const Swatch = ({ color, children }) => <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: color }} />{children}</span>;
const PLegend = PRIORITIES.map((p) => <Swatch key={p} color={PRIORITY[p].color}>{p} {PRIORITY[p].label}</Swatch>);

export default function Analytics() {
  const s = useSelector((st) => st.live.stats);
  const hist = useMemo(() => {
    if (!s) return [];
    const edges = [0, 30, 60, 90, 120, 180, 240, 360];
    return edges.slice(0, -1).map((a, i) => ({ bin: `${a}–${edges[i + 1]}`, n: s.responseMins.samples.filter((m) => m >= a && m < edges[i + 1]).length }));
  }, [s]);
  if (!s) return <div className="grid gap-3 p-4 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-72" />)}</div>;

  const hot = s.hotspots.slice(0, 10).map((h) => ({ district: h.district, critical: h.critical, other: h.open - h.critical, closed: h.total - h.open }));
  const emotions = Object.entries(s.emotions).map(([k, v]) => ({ k, v: Math.round(v * 10) / 10 })).sort((a, b) => b.v - a.v);
  const sources = Object.entries(s.sources).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
  const needs = Object.entries(s.needs).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
  const savedPct = s.reports ? Math.round((s.merged / s.reports) * 100) : 0;

  return (
    <div className="grid gap-3 p-3 lg:grid-cols-6">
      <section className="panel grid grid-cols-2 divide-line max-lg:divide-y sm:grid-cols-4 sm:divide-x lg:col-span-6" aria-label="Summary">
        {[
          ["Reports received", s.reports, `${s.total} unique after merging`],
          ["Duplicate reports merged", s.merged, `${savedPct}% fewer cases for coordinators to read`],
          ["Median report to rescue", s.responseMins.median, `${s.responseMins.samples.length} closed cases`, " min"],
          ["Critical share", s.total ? Math.round((s.byPriority.P1 / s.total) * 100) : 0, `${s.byPriority.P1} requests scored P1`, "%"],
        ].map(([label, v, sub, unit]) => (
          <div key={label} className="px-4 py-3">
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 font-condensed text-[32px] font-bold leading-none"><CountUp value={v} format={(n) => `${Math.round(n).toLocaleString("en-IN")}${unit || ""}`} /></p>
            <p className="mt-1 text-[11.5px] text-faint">{sub}</p>
          </div>
        ))}
      </section>

      <Card title="Requests over the last 6 hours" note="New requests per 10 minutes, by priority. Merged duplicates excluded." className="h-[340px] lg:col-span-4" legend={PLegend}
        cols={["Time", ...PRIORITIES, "Total"]} rows={s.timeline.map((b) => [clock(b.t), b.P1, b.P2, b.P3, b.P4, b.total])}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={s.timeline} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="t" {...AXIS} tickFormatter={clock} minTickGap={40} />
            <YAxis {...AXIS} allowDecimals={false} axisLine={false} />
            <Tooltip content={<Tip labelFormat={clock} />} cursor={{ stroke: "#9aa1ab", strokeWidth: 1 }} />
            {PRIORITIES.slice().reverse().map((p) => (
              <Area key={p} type="monotone" dataKey={p} name={`${p} ${PRIORITY[p].label}`} stackId="1" stroke={PRIORITY[p].color} strokeWidth={2} fill={PRIORITY[p].color} fillOpacity={0.22} isAnimationActive={false} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Priority mix" note="All unique requests" className="h-[340px] lg:col-span-2" cols={["Priority", "Requests", "Open"]} rows={PRIORITIES.map((p) => [`${p} ${PRIORITY[p].label}`, s.byPriority[p], s.openByPriority[p]])}>
        <ul className="space-y-4 pt-2">
          {PRIORITIES.map((p) => {
            const pct = s.total ? s.byPriority[p] / s.total : 0;
            return (
              <li key={p}>
                <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                  <span className="text-muted">{p} · {PRIORITY[p].label}</span>
                  <span className="num text-fg">{fmt(s.byPriority[p])} <span className="text-faint">({Math.round(pct * 100)}%)</span></span>
                </div>
                <div className="h-2.5 rounded-[4px] bg-ink-700"><div className="h-2.5 rounded-[4px]" style={{ width: `${pct * 100}%`, background: PRIORITY[p].color }} /></div>
                <p className="mt-1 text-[11.5px] text-faint"><span className="num">{s.openByPriority[p]}</span> still open</p>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Hotspots by district" note="Open requests, critical first. Closed shown for context." className="h-[380px] lg:col-span-3"
        legend={[<Swatch key="c" color="#FF3B3B">Open, critical</Swatch>, <Swatch key="o" color="#7FA8FF">Open, other</Swatch>, <Swatch key="d" color="#2f3440">Closed</Swatch>]}
        cols={["District", "Critical open", "Other open", "Closed"]} rows={hot.map((h) => [h.district, h.critical, h.other, h.closed])}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={hot} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }} barCategoryGap={6}>
            <CartesianGrid {...GRID} horizontal={false} vertical />
            <XAxis type="number" {...AXIS} allowDecimals={false} />
            <YAxis type="category" dataKey="district" {...AXIS} width={98} axisLine={false} tick={{ ...AXIS.tick, fontFamily: "Archivo Variable", fontSize: 12 }} />
            <Tooltip content={<Tip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
            <Bar dataKey="critical" name="Open, critical" stackId="a" fill="#FF3B3B" stroke="#111319" strokeWidth={2} isAnimationActive={false} />
            <Bar dataKey="other" name="Open, other" stackId="a" fill="#7FA8FF" stroke="#111319" strokeWidth={2} isAnimationActive={false} />
            <Bar dataKey="closed" name="Closed" stackId="a" fill="#2f3440" stroke="#111319" strokeWidth={2} radius={[0, 4, 4, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Time from report to rescue" note="Closed requests, minutes" className="h-[380px] lg:col-span-3" cols={["Minutes", "Requests"]} rows={hist.map((h) => [h.bin, h.n])}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={hist} margin={{ top: 4, right: 8, left: -18, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="bin" {...AXIS} />
            <YAxis {...AXIS} allowDecimals={false} axisLine={false} />
            <Tooltip content={<Tip labelFormat={(l) => `${l} min`} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
            <Bar dataKey="n" name="Requests" fill="#3D7BFF" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Emotion in pleas" note="Summed share of emotion words across requests" className="h-[300px] lg:col-span-2" cols={["Emotion", "Weight"]} rows={emotions.map((e) => [e.k, e.v])}>
        <HBars data={emotions} color="#C9A7FF" />
      </Card>
      <Card title="Needs detected" note="From triage rules" className="h-[300px] lg:col-span-2" cols={["Need", "Requests"]} rows={needs.map((e) => [e.k, e.v])}>
        <HBars data={needs} color="#7FA8FF" />
      </Card>
      <Card title="Channels" note="Where requests came from" className="h-[300px] lg:col-span-2" cols={["Channel", "Requests"]} rows={sources.map((e) => [e.k, e.v])}>
        <HBars data={sources} color="#9aa1ab" />
      </Card>
    </div>
  );
}

function HBars({ data, color }) {
  const max = Math.max(1, ...data.map((d) => d.v));
  return (
    <ul className="space-y-3 pt-1">
      {data.map((d) => (
        <li key={d.k} className="grid grid-cols-[84px_1fr_48px] items-center gap-3 text-[13px]" title={`${d.k}: ${d.v}`}>
          <span className="truncate capitalize text-muted">{d.k}</span>
          <div className="h-2.5 rounded-[4px] bg-ink-700"><div className="h-2.5 rounded-[4px]" style={{ width: `${(d.v / max) * 100}%`, background: color }} /></div>
          <span className="num text-right text-fg">{fmt(d.v)}</span>
        </li>
      ))}
    </ul>
  );
}
