import { useState } from "react";
import { useSelector } from "react-redux";
import { Waves, Ship, Tag, RotateCcw, MousePointerClick } from "lucide-react";
import KeralaMap from "../three/KeralaMap.jsx";
import Queue from "../components/Queue.jsx";
import ActivityFeed from "../components/ActivityFeed.jsx";
import RequestDrawer from "../components/RequestDrawer.jsx";
import SurgeControl from "../components/SurgeControl.jsx";
import { CountUp, PanelHeader } from "../components/ui.jsx";
import { PRIORITIES, PRIORITY } from "../lib/priority.js";
import { cx } from "../lib/format.js";

function IntakeBars({ timeline }) {
  const max = Math.max(4, ...timeline.map((b) => b.total));
  return (
    <div className="flex h-9 items-end gap-[2px]" aria-label="Requests per 10 minutes over the last 6 hours">
      {timeline.map((b) => (
        <div key={b.t} className="flex w-[5px] flex-col-reverse overflow-hidden rounded-[1.5px]" style={{ height: `${Math.max(4, (b.total / max) * 100)}%` }} title={`${b.total} ${b.total === 1 ? "request" : "requests"}`}>
          {PRIORITIES.map((p) => b[p] ? <div key={p} style={{ height: `${(b[p] / Math.max(1, b.total)) * 100}%`, background: PRIORITY[p].color }} /> : null)}
          {!b.total ? <div className="h-full bg-ink-700" /> : null}
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value, sub, tone, format }) {
  return (
    <div className="min-w-[132px] px-4 py-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={cx("mt-1 font-condensed text-[30px] font-bold leading-none tracking-[-0.01em]", tone)}>
        {value == null ? <span className="text-faint">–</span> : <CountUp value={value} format={format} />}
      </p>
      {sub ? <p className="mt-1 text-[11.5px] text-faint">{sub}</p> : null}
    </div>
  );
}

function Kpis() {
  const s = useSelector((st) => st.live.stats);
  if (!s) return <div className="skeleton h-[84px] shrink-0 rounded-[14px]" />;
  return (
    <section className="panel flex shrink-0 items-stretch divide-x divide-line overflow-x-auto" aria-label="Key figures">
      <Stat label="Open requests" value={s.open} sub={<><span className="num font-semibold text-p1">{s.openByPriority.P1}</span> critical · <span className="num">{s.openByPriority.P2}</span> high</>} />
      <Stat label="People awaiting rescue" value={s.peopleWaiting} sub="from open requests" />
      <Stat label="People rescued" value={s.peopleRescued} tone="text-ok" sub={<><span className="num">{s.rescued}</span> requests closed</>} />
      <div className="min-w-[150px] px-4 py-3">
        <p className="text-[12px] text-muted">Teams deployed</p>
        <p className="mt-1 font-condensed text-[30px] font-bold leading-none"><CountUp value={s.teamsOut} /><span className="text-faint">/{s.teamsTotal}</span></p>
        <div className="mt-2 flex gap-[3px]" aria-hidden>
          {Array.from({ length: s.teamsTotal }, (_, i) => <span key={i} className={cx("h-1.5 flex-1 rounded-full", i < s.teamsOut ? "bg-signal" : "bg-ink-700")} />)}
        </div>
      </div>
      <Stat label="Median report to rescue" value={s.responseMins.median} format={(n) => `${Math.round(n)} min`} sub={`${s.responseMins.samples.length} closed cases`} />
      <Stat label="Duplicates merged" value={s.merged} tone="text-signal-soft" sub={<>of <span className="num">{s.reports}</span> reports received</>} />
      <div className="ml-auto hidden min-w-[250px] px-4 py-3 xl:block">
        <p className="mb-1.5 flex justify-between text-[12px] text-muted"><span>Intake, last 6 hours</span><span className="num text-faint">10-min bins</span></p>
        <IntakeBars timeline={s.timeline} />
      </div>
    </section>
  );
}

function Toggle({ on, onClick, icon: Icon, children }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cx("flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors", on ? "bg-ink-700 text-fg" : "text-faint hover:text-muted")}>
      <Icon className={cx("size-3.5", on ? "text-signal-soft" : "")} aria-hidden />{children}
    </button>
  );
}

function Legend() {
  const s = useSelector((st) => st.live.stats);
  return (
    <div className="rounded-xl border border-line bg-ink-850/88 px-3 py-2.5 backdrop-blur-md">
      <ul className="space-y-1">
        {PRIORITIES.map((p) => (
          <li key={p} className="flex items-center gap-2 text-xs">
            <span className="h-3 w-[3px] rounded-full" style={{ background: PRIORITY[p].color, height: { P1: 14, P2: 11, P3: 8, P4: 6 }[p] }} aria-hidden />
            <span className="w-14 text-muted">{PRIORITY[p].label}</span>
            <span className="num ml-auto text-fg">{s?.openByPriority[p] ?? "–"}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 border-t border-line pt-1.5 text-xs text-muted"><span className="size-2 rotate-45 bg-fg" aria-hidden /> Rescue team</li>
        <li className="flex items-center gap-2 text-xs text-muted"><span className="h-px w-3 border-t border-dashed border-signal-soft" aria-hidden /> Dispatch route</li>
      </ul>
    </div>
  );
}

export default function Command() {
  const [layers, setLayers] = useState({ water: true, teams: true, labels: true });
  const [resetKey, setResetKey] = useState(0);
  const flip = (k) => setLayers((l) => ({ ...l, [k]: !l[k] }));
  const mode = useSelector((s) => s.session.mode);

  return (
    <div className="flex flex-col gap-3 p-3 lg:h-[calc(100dvh-56px)]">
      <Kpis />
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <section className="panel relative h-[62vh] min-w-0 flex-1 overflow-hidden lg:h-auto" aria-label="Kerala map of open requests">
          {mode === "connecting" ? <div className="skeleton absolute inset-0 rounded-none" /> : <KeralaMap className="absolute inset-0" layers={layers} resetKey={resetKey} />}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
            <div className="pointer-events-auto"><Legend /></div>
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-line bg-ink-850/88 p-1 backdrop-blur-md">
              <Toggle on={layers.water} onClick={() => flip("water")} icon={Waves}>Flood layer</Toggle>
              <Toggle on={layers.teams} onClick={() => flip("teams")} icon={Ship}>Teams</Toggle>
              <Toggle on={layers.labels} onClick={() => flip("labels")} icon={Tag}>Places</Toggle>
              <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
              <button onClick={() => setResetKey((k) => k + 1)} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-ink-700 hover:text-fg" aria-label="Reset view" title="Reset view"><RotateCcw className="size-3.5" /></button>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-3">
            <div className="pointer-events-auto"><SurgeControl /></div>
            <p className="hidden items-center gap-1.5 text-[11.5px] text-faint xl:flex"><MousePointerClick className="size-3.5" aria-hidden /> Click a beacon · drag to orbit · scroll to zoom · J/K to step the queue</p>
          </div>
          <RequestDrawer />
        </section>
        <aside className="panel flex min-h-[70vh] w-full shrink-0 flex-col overflow-hidden lg:min-h-0 lg:w-[400px]">
          <PanelHeader title="Triage queue"><span className="text-[11.5px] text-faint">Most urgent first</span></PanelHeader>
          <Queue />
          <div className="flex h-[210px] shrink-0 flex-col border-t border-line">
            <PanelHeader title="Activity" className="min-h-10"><span className="relative size-1.5 rounded-full bg-ok text-ok rg-ping" aria-hidden /></PanelHeader>
            <ActivityFeed />
          </div>
        </aside>
      </div>
    </div>
  );
}
