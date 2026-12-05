import { memo, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Search, Users, Layers, Inbox } from "lucide-react";
import { actions, selectQueue, selectOpen } from "../store/index.js";
import { PRIORITIES, PRIORITY } from "../lib/priority.js";
import { PriorityBadge, StatusPill, Segmented, Empty, useNow } from "./ui.jsx";
import { cx, timeAgo } from "../lib/format.js";
import { createSelector } from "@reduxjs/toolkit";

const LIMIT = 80;
const SOURCE = { sms: "SMS", whatsapp: "WhatsApp", helpline: "Helpline", web: "Web", app: "App" };

const selectOpenCounts = createSelector([selectOpen], (open) => {
  const c = { P1: 0, P2: 0, P3: 0, P4: 0 };
  for (const r of open) c[r.triage.priority] += 1;
  return c;
});

const Row = memo(function Row({ r, selected, now, onSelect }) {
  const fresh = now - r.createdAt < 6000;
  const p = r.triage.priority;
  return (
    <li>
      <button
        onClick={() => onSelect(r)}
        aria-current={selected ? "true" : undefined}
        data-id={r.id}
        className={cx(
          "group grid w-full grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1 border-b border-line/70 px-4 py-3 text-left transition-colors",
          selected ? "bg-ink-700" : "hover:bg-ink-750",
          fresh && !selected && "rg-arrive",
          r.status === "rescued" && "opacity-60",
        )}
        style={{ "--c": PRIORITY[p].color }}
      >
        <div className="pt-0.5"><PriorityBadge p={p} size="sm" /></div>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="num shrink-0 whitespace-nowrap font-semibold text-fg">{r.id}</span>
            <span className="truncate text-muted">{r.place}{r.district && r.district !== r.place ? `, ${r.district}` : ""}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted group-hover:text-fg/85">{r.message}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-faint">
            <StatusPill status={r.status} />
            {r.people ? <span className="inline-flex items-center gap-1"><Users className="size-3" aria-hidden /><span className="num">{r.people}</span></span> : null}
            {r.reports > 1 ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-signal/12 px-1.5 py-px font-medium text-signal-soft" title="Duplicate reports merged into this request">
                <Layers className="size-3" aria-hidden />×<span className="num">{r.reports}</span> reports
              </span>
            ) : null}
            <span>{SOURCE[r.source] || r.source}</span>
          </div>
        </div>
        <span className="num whitespace-nowrap pt-0.5 text-[11px] text-faint">{timeAgo(r.createdAt, now)}</span>
      </button>
    </li>
  );
});

export default function Queue() {
  const d = useDispatch();
  const list = useSelector(selectQueue);
  const counts = useSelector(selectOpenCounts);
  const filters = useSelector((s) => s.ui.filters);
  const selectedId = useSelector((s) => s.ui.selectedId);
  const now = useNow(5000);
  const listRef = useRef(null);
  const shown = list.slice(0, LIMIT);

  const onSelect = (r) => d(actions.ui.select(r.id));
  const toggleP = (p) => d(actions.ui.filters({ priorities: filters.priorities.includes(p) ? filters.priorities.filter((x) => x !== p) : [...filters.priorities, p] }));

  // J / K (or arrows) walk the queue.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest("input, textarea, [role=dialog]") || e.metaKey || e.ctrlKey) return;
      const k = e.key.toLowerCase();
      if (!["j", "k"].includes(k)) return;
      const idx = shown.findIndex((r) => r.id === selectedId);
      const next = shown[Math.max(0, Math.min(shown.length - 1, idx + (k === "j" ? 1 : -1)))];
      if (next) {
        d(actions.ui.select(next.id));
        listRef.current?.querySelector(`[data-id="${next.id}"]`)?.scrollIntoView({ block: "nearest" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, selectedId, d]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2.5 border-b border-line p-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <span className="sr-only">Search requests</span>
          <input
            value={filters.q}
            onChange={(e) => d(actions.ui.filters({ q: e.target.value }))}
            placeholder="Search ID, place, or words in the plea"
            className="h-9 w-full rounded-[10px] border border-line bg-ink-850 pl-9 pr-3 text-[13px] outline-none transition-colors placeholder:text-faint focus:border-signal"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1" role="group" aria-label="Filter by priority">
            {PRIORITIES.map((p) => {
              const on = filters.priorities.includes(p);
              return (
                <button
                  key={p}
                  onClick={() => toggleP(p)}
                  aria-pressed={on}
                  className={cx("num inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11.5px] font-semibold transition-colors", on ? "border-transparent text-ink-950" : "border-line text-muted hover:border-line-strong hover:text-fg")}
                  style={on ? { background: PRIORITY[p].color } : undefined}
                  title={`${PRIORITY[p].label} · ${counts[p]} open`}
                >
                  {!on ? <span className="size-1.5 rounded-full" style={{ background: PRIORITY[p].color }} aria-hidden /> : null}
                  {p}<span className={on ? "opacity-70" : "text-faint"}>{counts[p]}</span>
                </button>
              );
            })}
          </div>
          <Segmented
            label="Status"
            value={filters.status}
            onChange={(v) => d(actions.ui.filters({ status: v }))}
            options={[{ value: "open", label: "Open" }, { value: "new", label: "New" }, { value: "enroute", label: "En route" }, { value: "rescued", label: "Rescued" }]}
          />
        </div>
      </div>
      <ol ref={listRef} className="min-h-0 flex-1 overflow-y-auto" aria-label="Triage queue, most urgent first">
        {shown.map((r) => <Row key={r.id} r={r} selected={r.id === selectedId} now={now} onSelect={onSelect} />)}
        {!shown.length ? (
          <Empty icon={Inbox} title="No requests match these filters">Clear the search or priority filters to see the full queue.</Empty>
        ) : null}
        {list.length > LIMIT ? <li className="px-4 py-3 text-center text-xs text-faint">Showing the top <span className="num">{LIMIT}</span> of <span className="num">{list.length}</span>. Narrow with filters or search.</li> : null}
      </ol>
    </div>
  );
}
