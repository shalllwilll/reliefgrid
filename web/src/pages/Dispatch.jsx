import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { DndContext, DragOverlay, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { Users, Layers, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { actions, selectPrimary, selectTeams } from "../store/index.js";
import { guarded } from "../data/connection.js";
import { PriorityBadge, PanelHeader, useNow, Empty } from "../components/ui.jsx";
import { KIND_ICON, eta } from "../components/RequestDrawer.jsx";
import { sortQueue, TEAM_KIND, STATUS } from "../lib/priority.js";
import { cx, fmt, timeAgo } from "../lib/format.js";

const COLUMNS = [
  { id: "new", title: "Awaiting dispatch", hint: "Drag onto a free team to assign" },
  { id: "assigned", title: "Team assigned", hint: "Drop here from En route to undo" },
  { id: "enroute", title: "En route", hint: "Drag here to mark en route" },
  { id: "rescued", title: "Rescued", hint: "Drag here to close" },
];

function Card({ r, overlay, now }) {
  const team = useSelector((s) => (r.team ? s.teams.byId[r.team] : null));
  const d = useDispatch();
  const navigate = useNavigate();
  const drag = useDraggable({ id: r.id, data: { r } });
  return (
    <div
      ref={overlay ? undefined : drag.setNodeRef}
      className={cx("group rounded-xl border bg-ink-850 p-3 transition-[border-color,opacity,box-shadow]",
        overlay ? "w-[300px] rotate-[1.5deg] border-signal shadow-[0_24px_50px_-20px_rgba(0,0,0,0.9)]" : "border-line hover:border-line-strong",
        drag.isDragging && !overlay && "opacity-30")}
    >
      <div className="flex items-start gap-2">
        <button {...(overlay ? {} : drag.listeners)} {...(overlay ? {} : drag.attributes)} aria-label={`Move ${r.id}`} className="-ml-1 mt-0.5 cursor-grab touch-none rounded text-faint hover:text-muted active:cursor-grabbing"><GripVertical className="size-4" /></button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <PriorityBadge p={r.triage.priority} size="sm" />
            <button onClick={() => { d(actions.ui.select(r.id)); navigate("/command"); }} title="Open in the Command Center" className="num text-[13px] font-semibold hover:text-signal-soft">{r.id}</button>
            <span className="ml-auto num text-[11px] text-faint">{timeAgo(r.status === "rescued" ? r.rescuedAt : r.createdAt, now)}</span>
          </div>
          <p className="mt-1 truncate text-[12.5px] text-muted">{r.place}, {r.district}</p>
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-faint">{r.message}</p>
          <div className="mt-2 flex items-center gap-3 text-[11.5px] text-faint">
            {r.people ? <span className="inline-flex items-center gap-1"><Users className="size-3" aria-hidden /><span className="num">{r.people}</span></span> : null}
            {r.reports > 1 ? <span className="inline-flex items-center gap-1 text-signal-soft"><Layers className="size-3" aria-hidden />×<span className="num">{r.reports}</span></span> : null}
            {team ? <span className="ml-auto truncate text-muted">{team.name}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function Column({ col, items, total, now }) {
  const drop = useDroppable({ id: `col:${col.id}`, data: { status: col.id } });
  return (
    <section ref={drop.setNodeRef} className={cx("panel flex min-h-0 flex-col transition-colors", drop.isOver && "border-signal bg-signal/5")} aria-label={col.title}>
      <div className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold">
          <span className="size-2 rounded-full" style={{ background: STATUS[col.id].color }} aria-hidden />{col.title}
        </h2>
        <span className="num text-xs text-faint">{fmt(total)}</span>
      </div>
      <p className="px-3.5 pb-2 text-[11.5px] text-faint">{col.hint}</p>
      <div className="min-h-[120px] flex-1 space-y-2 overflow-y-auto px-2.5 pb-3">
        {items.map((r) => <Card key={r.id} r={r} now={now} />)}
        {!items.length ? <Empty title="Nothing here" className="py-8">{col.id === "new" ? "Every request has a team." : "Cards land here as work moves."}</Empty> : null}
        {total > items.length ? <p className="py-1 text-center text-[11.5px] text-faint">+{fmt(total - items.length)} more</p> : null}
      </div>
    </section>
  );
}

function TeamCard({ t, dragging }) {
  const drop = useDroppable({ id: `team:${t.id}`, data: { team: t }, disabled: t.status !== "available" });
  const req = useSelector((s) => (t.ticket ? s.requests.byId[t.ticket] : null));
  const Icon = KIND_ICON[t.kind];
  const free = t.status === "available";
  const e = dragging && free ? eta(t, dragging) : null;
  return (
    <li ref={drop.setNodeRef} className={cx("rounded-xl border p-3 transition-colors", drop.isOver ? "border-ok bg-ok/10" : dragging && free ? "border-line-strong border-dashed" : "border-line", !free && dragging && "opacity-40")}>
      <div className="flex items-center gap-3">
        <span className={cx("grid size-8 place-items-center rounded-lg", free ? "bg-ink-700 text-muted" : "bg-signal/15 text-signal-soft")}><Icon className="size-4" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">{t.name}</p>
          <p className="truncate text-[11.5px] text-faint">{TEAM_KIND[t.kind]} · {t.base} · seats <span className="num">{t.capacity}</span></p>
        </div>
        {e ? <span className="num text-xs font-semibold text-ok">{e.mins} min</span>
          : <span className={cx("text-[11px] font-medium", free ? "text-ok" : "text-signal-soft")}>{free ? "Free" : STATUS[req?.status]?.short || "Busy"}</span>}
      </div>
      {!free && req ? <p className="mt-2 truncate pl-11 text-[11.5px] text-muted"><span className="num text-fg">{req.id}</span> · {req.place}</p> : null}
    </li>
  );
}

function Gauge({ r }) {
  const used = r.total - r.available;
  const pct = used / r.total;
  const low = r.available / r.total < 0.25;
  return (
    <li>
      <div className="mb-1 flex items-baseline justify-between text-[13px]">
        <span className="text-muted">{r.name}</span>
        <span className="num text-xs"><span className={cx("font-semibold", low ? "text-amber" : "text-fg")}>{fmt(r.available)}</span><span className="text-faint"> / {fmt(r.total)} {r.unit} free</span></span>
      </div>
      <div className="h-1.5 rounded-full bg-ink-700"><div className={cx("h-1.5 rounded-full", low ? "bg-amber" : "bg-signal")} style={{ width: `${pct * 100}%` }} /></div>
    </li>
  );
}

export default function Dispatch() {
  const list = useSelector(selectPrimary);
  const teams = useSelector(selectTeams);
  const resources = useSelector((s) => s.teams.resources);
  const now = useNow(15000);
  const [active, setActive] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const cols = useMemo(() => {
    const by = { new: [], assigned: [], enroute: [], rescued: [] };
    for (const r of list) by[r.status]?.push(r);
    by.new.sort(sortQueue);
    by.rescued.sort((a, b) => (b.rescuedAt || 0) - (a.rescuedAt || 0));
    return by;
  }, [list]);

  const onDragEnd = async ({ active: a, over }) => {
    setActive(null);
    if (!over) return;
    const r = a.data.current.r;
    try {
      if (over.data.current?.team) {
        if (r.status !== "new") { toast.error(`${r.id} already has a team. Return it to the queue first.`); return; }
        const t = over.data.current.team;
        await guarded((api) => api.assign(r.id, t.id));
        toast.success(`${t.name} assigned to ${r.id}.`);
      } else if (over.data.current?.status) {
        const status = over.data.current.status;
        if (status === r.status) return;
        if (status === "new" && !r.team) return;
        if ((status === "enroute" || status === "rescued" || status === "assigned") && !r.team) { toast.error("Assign a team first: drop the card on a free team."); return; }
        await guarded((api) => api.setStatus(r.id, status));
        toast.success(`${r.id} moved to ${STATUS[status].short}.`);
      }
    } catch (e) { if (!e.cancelled) toast.error(e.message); }
  };

  const free = teams.filter((t) => t.status === "available").length;

  return (
    <DndContext sensors={sensors} onDragStart={(e) => setActive(e.active.data.current.r)} onDragCancel={() => setActive(null)} onDragEnd={onDragEnd}>
      <div className="grid gap-3 p-3 xl:h-[calc(100dvh-56px)] xl:grid-cols-[1fr_330px]">
        <div className="grid min-h-0 gap-3 md:grid-cols-2 2xl:grid-cols-4">
          {COLUMNS.map((c) => <Column key={c.id} col={c} items={cols[c.id].slice(0, c.id === "new" ? 40 : 25)} total={cols[c.id].length} now={now} />)}
        </div>
        <aside className="flex min-h-0 flex-col gap-3">
          <section className="panel flex min-h-0 flex-1 flex-col">
            <PanelHeader title="Rescue teams"><span className="num text-xs text-faint">{free} of {teams.length} free</span></PanelHeader>
            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">{teams.map((t) => <TeamCard key={t.id} t={t} dragging={active} />)}</ul>
          </section>
          <section className="panel">
            <PanelHeader title="Supplies"><span className="text-[11px] text-faint">Illustrative stock levels</span></PanelHeader>
            <ul className="space-y-3 p-4">{resources.map((r) => <Gauge key={r.id} r={r} />)}</ul>
          </section>
        </aside>
      </div>
      <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.16,1,0.3,1)" }}>{active ? <Card r={active} overlay now={now} /> : null}</DragOverlay>
    </DndContext>
  );
}
