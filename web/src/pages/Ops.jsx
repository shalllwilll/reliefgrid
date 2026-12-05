import { useSelector } from "react-redux";
import { AnimatePresence, motion } from "motion/react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { Server, Box, CircleCheck, CircleX, CircleDashed, GitBranch } from "lucide-react";
import checks from "../data/checks.json";
import { PanelHeader } from "../components/ui.jsx";
import { cx, clock } from "../lib/format.js";

const SERVICES = [
  { key: "intake", name: "Intake API", tech: "Node · Express · Socket.IO", port: 4000, role: "Receives pleas, runs the pipeline, pushes live updates" },
  { key: "triage", name: "Triage", tech: "Python · Flask · VADER", port: 5001, role: "Scores urgency, detects duplicates, writes the sitrep" },
  { key: "core", name: "Core", tech: "Python · Django · SQLite", port: 8001, role: "Teams, supplies and the assignment log, with admin" },
  { key: "mongo", name: "Database", tech: "MongoDB · Mongoose", port: 27017, role: "Stores every request; in-memory fallback if down" },
];

const PIPELINE = [
  { id: "lint", name: "Lint", cmd: "eslint · pylint" },
  { id: "test", name: "Unit tests", cmd: "pytest services/triage" },
  { id: "build", name: "Build web", cmd: "vite build" },
  { id: "images", name: "Docker images", cmd: "docker build ×4" },
  { id: "deploy", name: "Deploy", cmd: "kubectl apply -f ops/k8s" },
];

function Pods({ label, count }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-[13px]">
        <span className="font-medium">{label}</span>
        <span className="num text-muted"><span className="text-lg font-semibold text-fg">{count ?? "–"}</span> / 10 pods</span>
      </div>
      <div className="grid grid-cols-10 gap-1.5">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="relative aspect-square rounded-md border border-line bg-ink-850">
            <AnimatePresence>
              {count != null && i < count ? (
                <motion.div key="pod" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={cx("absolute inset-0 grid place-items-center rounded-md", i < 2 ? "bg-signal/25 text-signal-soft" : "bg-amber/20 text-amber")}>
                  <Box className="size-3.5" aria-hidden />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}

function Spark({ data, k, color, name, unit }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
        <CartesianGrid stroke="#22262f" vertical={false} />
        <XAxis dataKey="at" tickFormatter={(t) => clock(t)} stroke="#2f3440" tick={{ fill: "#9aa1ab", fontSize: 10 }} tickLine={false} minTickGap={50} />
        <YAxis stroke="#2f3440" tick={{ fill: "#9aa1ab", fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ stroke: "#9aa1ab" }}
          content={({ active, payload, label }) => active && payload?.length ? (
            <div className="rounded-lg border border-line-strong bg-ink-850 px-2.5 py-1.5 text-xs"><span className="text-muted">{new Date(label).toLocaleTimeString("en-IN", { hour12: false })}</span> <span className="num ml-2">{payload[0].value ?? "–"} {unit}</span></div>
          ) : null}
        />
        <Line type="monotone" dataKey={k} name={name} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

export default function Ops() {
  const services = useSelector((s) => s.session.services);
  const mode = useSelector((s) => s.session.mode);
  const ops = useSelector((s) => s.live.ops);
  const hist = useSelector((s) => s.live.opsHistory);
  const surge = useSelector((s) => s.live.surge);
  const byId = Object.fromEntries((checks.checks || []).map((c) => [c.id, c]));

  return (
    <div className="grid gap-3 p-3 lg:grid-cols-3">
      <section className="grid gap-3 sm:grid-cols-2 lg:col-span-3 xl:grid-cols-4" aria-label="Services">
        {SERVICES.map((svc) => {
          const up = mode === "live" && services[svc.key];
          return (
            <div key={svc.key} className="panel p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Server className="size-4 text-faint" aria-hidden />
                  <h2 className="text-[14px] font-semibold">{svc.name}</h2>
                </div>
                <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", up ? "text-ok" : mode === "sim" ? "text-faint" : "text-alert")}>
                  <span className={cx("relative size-2 rounded-full", up ? "bg-ok text-ok rg-ping" : mode === "sim" ? "bg-faint" : "bg-alert")} />
                  {up ? "Healthy" : mode === "sim" ? "Not connected" : "Down"}
                </span>
              </div>
              <p className="mt-2 text-xs text-muted">{svc.tech}</p>
              <p className="mt-1 text-[12.5px] text-faint">{svc.role}</p>
              <p className="num mt-3 text-[11px] text-faint">:{svc.port}</p>
            </div>
          );
        })}
      </section>

      <section className="panel lg:col-span-2">
        <PanelHeader title="Throughput and latency"><span className="text-[11px] text-faint">Measured by the {mode === "live" ? "intake API" : "browser engine"}, last 90 s</span></PanelHeader>
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div>
            <p className="text-xs text-muted">Requests per second</p>
            <p className="num text-2xl font-semibold">{ops ? ops.rps.toFixed(1) : "–"}</p>
            <div className="mt-2 h-40"><Spark data={hist} k="rps" color="#7FA8FF" name="rps" unit="req/s" /></div>
          </div>
          <div>
            <p className="text-xs text-muted">Triage latency, p95</p>
            <p className="num text-2xl font-semibold">{ops?.triageP95 != null ? `${ops.triageP95} ms` : "–"}</p>
            <div className="mt-2 h-40"><Spark data={hist} k="p95" color="#3BD671" name="p95" unit="ms" /></div>
          </div>
        </div>
      </section>

      <section className="panel">
        <PanelHeader title="Autoscaling"><span className="rounded-md bg-amber/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber">Simulated</span></PanelHeader>
        <div className="space-y-5 p-4">
          <Pods label="intake-api" count={ops?.replicas?.intake} />
          <Pods label="triage" count={ops?.replicas?.triage} />
          <div className="flex items-center justify-between text-xs text-muted">
            <span>CPU, intake pool</span>
            <span className="num text-fg">{ops?.cpu ?? "–"}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-ink-700"><div className={cx("h-1.5 rounded-full transition-[width] duration-700", (ops?.cpu || 0) > 70 ? "bg-amber" : "bg-signal")} style={{ width: `${ops?.cpu || 0}%` }} /></div>
          <p className="text-[12px] leading-relaxed text-faint">
            Pod counts follow the same rule as the HorizontalPodAutoscaler in <span className="num text-muted">ops/k8s</span> (min 2, max 10) but are computed from measured load, not read from a cluster. {surge?.active ? "A surge drill is running now." : "Start a surge drill from the Command Center to watch it scale."}
          </p>
        </div>
      </section>

      <section className="panel lg:col-span-3">
        <PanelHeader title="Delivery pipeline">
          <span className="flex items-center gap-1.5 text-[11px] text-faint"><GitBranch className="size-3.5" aria-hidden />.github/workflows/ci.yml{checks.ranAt ? ` · local run ${new Date(checks.ranAt).toLocaleString("en-IN", { hour12: false })}` : ""}</span>
        </PanelHeader>
        <ol className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((st) => {
            const c = byId[st.id];
            const Icon = c?.ok === true ? CircleCheck : c?.ok === false ? CircleX : CircleDashed;
            return (
              <li key={st.id} className="rounded-xl border border-line p-3">
                <div className="flex items-center gap-2">
                  <Icon className={cx("size-4", c?.ok === true ? "text-ok" : c?.ok === false ? "text-alert" : "text-faint")} aria-hidden />
                  <h3 className="text-[13px] font-semibold">{st.name}</h3>
                </div>
                <p className="num mt-1.5 text-[11.5px] text-muted">{st.cmd}</p>
                <p className="mt-1 text-[11.5px] text-faint">{c ? c.detail : "Runs in CI on push"}</p>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
