// One API surface, two adapters: the live services (REST + Socket.IO) or the in-browser
// demo engine. Both feed the same Redux actions, so every screen works either way.
import { io } from "socket.io-client";
import { store, actions } from "../store/index.js";
import { bus } from "../lib/bus.js";
import { createSimEngine, localSitrep } from "../engine/sim.js";
import { triage as browserTriage } from "@shared/triage.js";

// Where the services live. Locally the Vite proxy serves them on the same origin;
// a hosted build is given their addresses at build time (bare hosts get https).
const base = (v) => (!v ? "" : /^https?:\/\//.test(v) ? v.replace(/\/$/, "") : `https://${v}`);
const API = base(import.meta.env.VITE_API_URL);
const TRIAGE = base(import.meta.env.VITE_TRIAGE_URL) || "/triage-api";

let adapter = null;
let socket = null;
let fallbackTimer = null;
let healthTimer = null;
let connecting = null;
const pending = [];

const d = (a) => store.dispatch(a);

function onEvent(type, payload) {
  switch (type) {
    case "request:new":
      d(actions.requests.upsert(payload));
      bus.emit("intake", { priority: payload.triage.priority, request: payload });
      break;
    case "request:merged":
      d(actions.requests.upsertMany([payload.request, payload.into]));
      bus.emit("intake", { priority: payload.request.triage.priority, merged: true, request: payload.into });
      break;
    case "request:update":
      d(actions.requests.upsert(payload));
      bus.emit("update", payload);
      break;
    case "team:update": d(actions.teams.upsert(payload)); break;
    case "feed": d(actions.live.feed(payload)); break;
    case "stats": d(actions.live.stats(payload)); break;
    case "ops": d(actions.live.ops(payload)); break;
    case "surge": d(actions.live.surge(payload)); break;
    default: break;
  }
}

// ---------------- live adapter ----------------
async function http(path, { method = "GET", body, auth = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = store.getState().session.token;
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status}).`);
    err.status = res.status;
    if (res.status === 401) { d(actions.session.signOut()); d(actions.session.loginOpen(true)); }
    throw err;
  }
  return data;
}

function liveAdapter() {
  return {
    mode: "live",
    submit: (body) => http("/api/requests", { method: "POST", body }),
    preview: async (message) => {
      try {
        const r = await fetch(`${TRIAGE}/triage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }), signal: AbortSignal.timeout(900) });
        if (r.ok) return r.json();
      } catch { /* fall through to the browser engine */ }
      return browserTriage(message);
    },
    assign: (id, teamId) => http(`/api/requests/${id}`, { method: "PATCH", body: { teamId }, auth: true }),
    setStatus: (id, status) => http(`/api/requests/${id}`, { method: "PATCH", body: { status }, auth: true }),
    surge: (count, seconds) => http("/api/sim/surge", { method: "POST", body: { count, seconds }, auth: true }),
    reset: async () => { await http("/api/sim/reset", { method: "POST", auth: true }); await hydrateLive(); },
    sitrep: async () => {
      const r = await http("/api/sitrep", { method: "POST" });
      return { ...r, report: r.report || localSitrep(r.stats), engine: r.report ? "flask" : "browser" };
    },
    login: (email, password) => http("/api/auth/login", { method: "POST", body: { email, password } }),
    detail: (id) => http(`/api/requests/${id}`),
    health: () => http("/api/health"),
  };
}

async function hydrateLive() {
  const [reqs, teams, stats, feed, health] = await Promise.all([
    http("/api/requests?includeMerged=1&limit=5000"),
    http("/api/teams"),
    http("/api/stats"),
    http("/api/feed"),
    http("/api/health"),
  ]);
  d(actions.requests.hydrate(reqs.requests));
  d(actions.teams.hydrate(teams));
  d(actions.live.stats(stats));
  d(actions.live.feed(feed.feed));
  d(actions.session.services({ intake: true, triage: health.triage, core: health.core, mongo: health.mongo }));
}

async function startLive() {
  socket?.removeAllListeners(); socket?.close(); socket = null;
  clearInterval(healthTimer); clearTimeout(fallbackTimer);
  const health = await fetch(`${API}/api/health`, { signal: AbortSignal.timeout(1500) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("unhealthy"))));
  if (health.status !== "ok") throw new Error("unhealthy");
  adapter = liveAdapter();
  await hydrateLive();
  const opts = { transports: ["websocket", "polling"], reconnectionDelay: 800 };
  socket = API ? io(API, opts) : io(opts);
  for (const evt of ["request:new", "request:merged", "request:update", "team:update", "feed", "stats", "ops", "surge"]) {
    socket.on(evt, (p) => onEvent(evt, p));
  }
  socket.on("hello", (p) => { if (p.surge) d(actions.live.surge(p.surge)); });
  socket.on("reset", () => hydrateLive());
  socket.on("disconnect", () => {
    d(actions.session.reconnecting(true));
    clearTimeout(fallbackTimer);
    // If the services stay down, keep the demo alive with the browser engine.
    fallbackTimer = setTimeout(() => { if (!socket?.connected) switchToSim("Lost the live services. Switched to the browser demo engine."); }, 7000);
  });
  socket.on("connect", () => {
    clearTimeout(fallbackTimer);
    if (store.getState().session.mode === "live") { d(actions.session.reconnecting(false)); hydrateLive().catch(() => {}); }
  });
  // Health of downstream services (Flask, Django) changes independently.
  // A proxied websocket can stay open after the intake API dies, so two failed
  // health checks in a row also hand over to the browser engine.
  let misses = 0;
  healthTimer = setInterval(() => {
    if (adapter?.mode !== "live") return;
    adapter.health()
      .then((h) => { misses = 0; d(actions.session.services({ intake: true, triage: h.triage, core: h.core, mongo: h.mongo })); })
      .catch(() => {
        misses += 1;
        d(actions.session.services({ intake: false }));
        if (misses >= 2) switchToSim("Lost the live services. Switched to the browser demo engine.");
      });
  }, 4000);
  d(actions.session.mode("live"));
}

function startSim() {
  if (adapter?.mode === "sim") adapter.stop();
  const engine = createSimEngine(onEvent);
  const snap = engine.start();
  // Sim reset: a fresh engine, so stale timers can't resurrect old requests.
  engine.reset = async () => { startSim(); };
  adapter = engine;
  d(actions.requests.hydrate(snap.requests));
  d(actions.teams.hydrate({ teams: snap.teams, resources: snap.resources, source: "browser" }));
  d(actions.live.stats(snap.stats));
  d(actions.live.feed(snap.feed));
  d(actions.session.services(snap.services));
  d(actions.session.mode("sim"));
}

let notify = () => {};
export function onNotice(fn) { notify = fn; }

function switchToSim(message) {
  if (adapter?.mode === "sim") return;
  clearInterval(healthTimer);
  socket?.removeAllListeners(); socket?.close(); socket = null;
  startSim();
  notify(message, "warn");
  autoRetry();
}

// Hosted services sleep when idle and take a while to wake. Keep checking in the
// background for a few minutes and move to live data as soon as they answer.
let retryTimer = null;
function autoRetry() {
  clearInterval(retryTimer);
  const until = Date.now() + 10 * 60 * 1000;
  retryTimer = setInterval(async () => {
    if (adapter?.mode !== "sim" || Date.now() > until) { clearInterval(retryTimer); return; }
    if (await retryLive()) { clearInterval(retryTimer); notify("Connected to the live services.", "ok"); }
  }, 12000);
}

export function connect() {
  connecting ||= startLive().catch(() => { startSim(); autoRetry(); });
  return connecting;
}

export async function retryLive() {
  try {
    const engine = adapter;
    await startLive();
    if (engine?.mode === "sim") engine.stop();
    return true;
  } catch {
    if (adapter?.mode !== "sim" && store.getState().session.mode === "sim") { /* keep running the engine */ }
    return false;
  }
}

export function api() {
  if (!adapter) throw new Error("Still connecting. Try again in a moment.");
  return adapter;
}

// Runs a coordinator-only action. Without a session it opens sign-in and
// replays the action once the coordinator is signed in.
export function guarded(fn) {
  if (store.getState().session.token) return fn(api());
  d(actions.session.loginOpen(true));
  return new Promise((resolve, reject) => pending.push({ fn, resolve, reject }));
}

export function flushPending(signedIn) {
  const list = pending.splice(0);
  for (const p of list) {
    if (signedIn) Promise.resolve().then(() => p.fn(api())).then(p.resolve, p.reject);
    else p.reject(Object.assign(new Error("Sign-in cancelled."), { cancelled: true }));
  }
}
