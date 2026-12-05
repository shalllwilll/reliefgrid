import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AnimatePresence, motion } from "motion/react";
import { X, MapPin, Users, Phone, User, Layers, Ship, Stethoscope, Plane, Truck, Package, Check, Navigation, RotateCcw, Crosshair } from "lucide-react";
import { toast } from "sonner";
import { actions, selectSelected, selectTeams } from "../store/index.js";
import { api, guarded } from "../data/connection.js";
import { haversineM } from "@shared/triage.js";
import { SPEED } from "../three/geo.js";
import { PriorityBadge, Button, useNow } from "./ui.jsx";
import { HighlightedMessage, ScoreBar, ReasonList, EmotionBars } from "./triage.jsx";
import { clock, cx, maskPhone, timeAgo } from "../lib/format.js";
import { STATUS, TEAM_KIND } from "../lib/priority.js";

export const KIND_ICON = { boat: Ship, medical: Stethoscope, air: Plane, ground: Truck, supply: Package };
const ENGINE = { flask: "Flask triage service", fallback: "Browser fallback (Flask timed out)", browser: "Browser demo engine" };

function Section({ title, children, aside }) {
  return (
    <section className="border-b border-line px-5 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-fg">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function eta(team, req) {
  const km = haversineM(team.lat, team.lon, req.lat, req.lon) / 1000;
  return { km, mins: Math.round(4 + (km / SPEED[team.kind]) * 60) };
}

function Timeline({ r }) {
  const steps = [
    ["Reported", r.createdAt],
    ["Team assigned", r.assignedAt],
    ["En route", r.status === "enroute" || r.status === "rescued" ? (r.enrouteAt || r.assignedAt) : null],
    ["Rescued", r.rescuedAt],
  ];
  const reached = { new: 0, assigned: 1, enroute: 2, rescued: 3 }[r.status] ?? 0;
  return (
    <ol className="relative grid grid-cols-4 gap-2">
      {steps.map(([label, at], i) => (
        <li key={label} className="relative">
          <div className={cx("mb-2 h-1 rounded-full", i <= reached ? (i === 3 ? "bg-ok" : "bg-signal") : "bg-ink-700")} />
          <p className={cx("text-[12px] font-medium", i <= reached ? "text-fg" : "text-faint")}>{label}</p>
          <p className="num text-[11px] text-faint">{i <= reached && at ? clock(at) : "–"}</p>
        </li>
      ))}
    </ol>
  );
}

function Assign({ r }) {
  const teams = useSelector(selectTeams);
  const [choice, setChoice] = useState(null);
  const [busy, setBusy] = useState(false);
  const ranked = useMemo(() => teams
    .map((t) => ({ ...t, ...eta(t, r) }))
    .sort((a, b) => (a.status === "available" ? 0 : 1) - (b.status === "available" ? 0 : 1) || a.mins - b.mins), [teams, r]);
  const best = ranked.find((t) => t.status === "available");
  const picked = choice || best?.id;

  const assign = async () => {
    setBusy(true);
    try {
      const team = teams.find((t) => t.id === picked);
      await guarded((a) => a.assign(r.id, picked));
      toast.success(`${team.name} assigned to ${r.id}.`, { description: "Logged in the core service. Field updates arrive live." });
    } catch (e) {
      if (!e.cancelled) toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <ul className="max-h-[232px] space-y-1 overflow-y-auto pr-1" role="radiogroup" aria-label="Choose a team">
        {ranked.map((t) => {
          const Icon = KIND_ICON[t.kind];
          const free = t.status === "available";
          const on = picked === t.id;
          return (
            <li key={t.id}>
              <button
                role="radio"
                aria-checked={on}
                disabled={!free}
                onClick={() => setChoice(t.id)}
                className={cx("grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[10px] border px-3 py-2 text-left transition-colors",
                  on ? "border-signal bg-signal/10" : "border-line hover:border-line-strong", !free && "opacity-45")}
              >
                <Icon className={cx("size-4", on ? "text-signal-soft" : "text-muted")} aria-hidden />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{t.name} {t.id === best?.id ? <span className="ml-1 text-[11px] font-medium text-ok">Nearest</span> : null}</p>
                  <p className="truncate text-[11.5px] text-faint">{TEAM_KIND[t.kind]} · {t.base} · seats <span className="num">{t.capacity}</span>{!free ? ` · busy on ${t.ticket}` : ""}</p>
                </div>
                <div className="text-right">
                  <p className="num text-[13px] font-semibold">{t.mins} min</p>
                  <p className="num text-[11px] text-faint">{t.km.toFixed(1)} km</p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {r.people && best && best.capacity < r.people ? <p className="mt-2 text-xs text-amber">{r.people} people reported. The nearest team seats {best.capacity}; plan a second trip.</p> : null}
      <Button variant="primary" className="mt-3 w-full" onClick={assign} loading={busy} disabled={!picked}>
        <Navigation className="size-4" aria-hidden /> Dispatch {teams.find((t) => t.id === picked)?.name || "team"}
      </Button>
      <p className="mt-2 text-center text-[11px] text-faint">ETA estimates use straight-line distance and typical speeds per team type.</p>
    </div>
  );
}

function Progress({ r }) {
  const team = useSelector((s) => (r.team ? s.teams.byId[r.team] : null));
  const [busy, setBusy] = useState(null);
  const run = (status, msg) => async () => {
    setBusy(status);
    try { await guarded((a) => a.setStatus(r.id, status)); toast.success(msg); } catch (e) { if (!e.cancelled) toast.error(e.message); } finally { setBusy(null); }
  };
  const Icon = team ? KIND_ICON[team.kind] : Ship;
  return (
    <div className="space-y-4">
      {team ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-ink-850 p-3">
          <span className="grid size-9 place-items-center rounded-lg bg-signal/15 text-signal-soft"><Icon className="size-4" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">{team.name}</p>
            <p className="text-xs text-faint">{TEAM_KIND[team.kind]} from {team.base} · ETA <span className="num">{eta(team, r).mins}</span> min</p>
          </div>
        </div>
      ) : null}
      <Timeline r={r} />
      {r.status !== "rescued" ? (
        <div className="flex gap-2">
          {r.status === "assigned" ? <Button size="sm" onClick={run("enroute", `${r.id} marked en route.`)} loading={busy === "enroute"}><Navigation className="size-3.5" aria-hidden />Mark en route</Button> : null}
          <Button size="sm" variant="primary" onClick={run("rescued", `${r.id} marked rescued.`)} loading={busy === "rescued"} className="!bg-ok !text-ink-950 hover:!bg-[#5ce08a]"><Check className="size-3.5" aria-hidden />Mark rescued</Button>
          <Button size="sm" variant="ghost" onClick={run("new", `${r.id} returned to the queue.`)} loading={busy === "new"}><RotateCcw className="size-3.5" aria-hidden />Return to queue</Button>
        </div>
      ) : <p className="text-[13px] text-ok">Closed. {r.people || 1} people reached safety{r.rescuedAt ? `, ${Math.round((r.rescuedAt - r.createdAt) / 60000)} min after the first report` : ""}.</p>}
    </div>
  );
}

function Cluster({ r }) {
  const [merged, setMerged] = useState(null);
  useEffect(() => {
    let live = true;
    setMerged(null);
    api().detail(r.id).then((d) => live && setMerged(d.merged || [])).catch(() => live && setMerged([]));
    return () => { live = false; };
  }, [r.id, r.reports]);
  if (merged === null) return <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="skeleton h-14" />)}</div>;
  return (
    <ul className="space-y-2">
      {merged.map((m) => (
        <li key={m.id} className="rounded-[10px] border border-line bg-ink-850 px-3 py-2">
          <div className="flex items-center justify-between text-xs">
            <span className="num font-semibold text-fg">{m.id}</span>
            <span className="text-faint">{m.source} · {timeAgo(m.createdAt)}</span>
          </div>
          <p className="mt-1 line-clamp-2 text-[12.5px] text-muted">{m.message}</p>
          {m.dedupe ? (
            <p className="mt-1.5 flex flex-wrap gap-1">
              {m.dedupe.signals.map((s) => <span key={s} className="rounded-md bg-signal/12 px-1.5 py-px text-[11px] text-signal-soft">{s}</span>)}
              <span className="num rounded-md bg-ink-700 px-1.5 py-px text-[11px] text-muted">match {Math.round(m.dedupe.score * 100)}%</span>
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default function RequestDrawer() {
  const r = useSelector(selectSelected);
  const d = useDispatch();
  const now = useNow(15000);
  const close = () => d(actions.ui.select(null));

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !e.target.closest("[role=dialog]")) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <AnimatePresence>
      {r ? (
        <motion.aside
          key="drawer"
          initial={{ x: 32, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 24, opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-y-0 right-0 z-20 flex w-full max-w-[440px] flex-col max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:max-w-none border-l border-line-strong bg-ink-800 shadow-[-24px_0_60px_-30px_rgba(0,0,0,0.9)]"
          aria-label={`Request ${r.id}`}
        >
          <header className="flex items-start gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <PriorityBadge p={r.triage.priority} />
                {r.triage.escalatedFrom ? <span className="text-[11px] text-amber">escalated from {r.triage.escalatedFrom}</span> : null}
                <span className="text-xs text-muted">{STATUS[r.status]?.label}</span>
              </div>
              <h2 className="num text-xl font-semibold tracking-[-0.01em]">{r.id}</h2>
              <p className="text-[13px] text-muted">{r.place}, {r.district} · {timeAgo(r.createdAt, now)} via {r.source}{r.synthetic ? " · synthetic" : ""}</p>
            </div>
            <button onClick={() => d(actions.ui.flyTo({ lat: r.lat, lon: r.lon, id: r.id }))} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-ink-700 hover:text-fg" aria-label="Centre map on this request" title="Centre map"><Crosshair className="size-4" /></button>
            <button onClick={close} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-ink-700 hover:text-fg" aria-label="Close details"><X className="size-4" /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <section className="border-b border-line px-5 py-4">
              <HighlightedMessage text={r.message} spans={r.triage.spans} />
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
                <div className="flex items-center gap-2 text-muted"><Users className="size-3.5 text-faint" aria-hidden /><dt className="sr-only">People</dt><dd><span className="num text-fg">{r.people || "?"}</span> people</dd></div>
                <div className="flex items-center gap-2 text-muted"><User className="size-3.5 text-faint" aria-hidden /><dt className="sr-only">Reporter</dt><dd className="truncate">{r.name}</dd></div>
                <div className="flex items-center gap-2 text-muted"><Phone className="size-3.5 text-faint" aria-hidden /><dt className="sr-only">Phone</dt><dd className="num">{maskPhone(r.phone)}</dd></div>
                <div className="flex items-center gap-2 text-muted"><MapPin className="size-3.5 text-faint" aria-hidden /><dt className="sr-only">Coordinates</dt><dd className="num">{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</dd></div>
              </dl>
            </section>

            {r.status === "merged" ? (
              <Section title="Merged duplicate">
                <p className="text-[13px] text-muted">This report was merged into <button className="num font-semibold text-signal-soft underline" onClick={() => d(actions.ui.select(r.duplicateOf))}>{r.duplicateOf}</button>{r.dedupe ? ` (${r.dedupe.signals.join(", ")})` : ""}.</p>
              </Section>
            ) : r.status === "new" ? (
              <Section title="Dispatch a team"><Assign r={r} /></Section>
            ) : (
              <Section title="Field progress"><Progress r={r} /></Section>
            )}

            <Section title="Why this priority" aside={<span className="text-[11px] text-faint">{ENGINE[r.triage.engine] || r.triage.engine}</span>}>
              <ScoreBar triage={r.triage} />
              <ReasonList reasons={r.triage.reasons} />
              {r.triage.needs?.length ? (
                <p className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted">Needs:{r.triage.needs.map((n) => <span key={n} className="rounded-md bg-ink-700 px-1.5 py-px capitalize text-fg">{n}</span>)}</p>
              ) : null}
            </Section>

            {r.reports > 1 ? (
              <Section title={`Duplicate reports merged (${r.reports - 1})`} aside={<Layers className="size-4 text-signal-soft" aria-hidden />}>
                <Cluster r={r} />
              </Section>
            ) : null}

            <Section title="Emotion profile">
              <EmotionBars emotions={r.triage.emotions} sentiment={r.triage.sentiment} />
            </Section>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
