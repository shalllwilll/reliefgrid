// ReliefGrid intake API: Express + Socket.IO + MongoDB.
import http from "node:http";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { PORT, JWT_SECRET, DEMO_USER, AMBIENT, TRIAGE_URL } from "./config.js";
import { state, connectMongo, loadFromMongo, pushFeed, persist } from "./store.js";
import { ingest, validate } from "./pipeline.js";
import { computeStats } from "./stats.js";
import { metrics } from "./metrics.js";
import { loadRoster, coreHealth } from "./core.js";
import { seed, startAmbient, surge, assign, advance } from "./sim.js";

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(cors());
app.use(express.json({ limit: "64kb" }));

// ---------- auth (JWT) ----------
function requireAuth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer /, "");
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Sign in as a coordinator to do this." });
  }
}

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  if (email !== DEMO_USER.email || password !== DEMO_USER.password) {
    return res.status(401).json({ error: "That email and password don't match a coordinator account." });
  }
  const user = { email, name: DEMO_USER.name, role: DEMO_USER.role };
  res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: "12h" }), user });
});

// ---------- health ----------
app.get("/api/health", async (_req, res) => {
  let triage = false;
  try { triage = (await fetch(`${TRIAGE_URL}/health`, { signal: AbortSignal.timeout(800) })).ok; } catch { triage = false; }
  const core = await coreHealth();
  res.json({ status: "ok", service: "intake", mongo: state.mongo, triage, core, uptime: Math.round(process.uptime()), requests: state.requests.size });
});

// ---------- requests ----------
app.get("/api/requests", (req, res) => {
  const { priority, status, district, q, limit = 400, includeMerged } = req.query;
  let list = [...state.requests.values()];
  if (!includeMerged) list = list.filter((r) => r.status !== "merged");
  if (priority) list = list.filter((r) => priority.split(",").includes(r.triage.priority));
  if (status) list = list.filter((r) => status.split(",").includes(r.status));
  if (district) list = list.filter((r) => r.district === district);
  if (q) {
    const needle = String(q).toLowerCase();
    list = list.filter((r) => `${r.id} ${r.message} ${r.place} ${r.district} ${r.name}`.toLowerCase().includes(needle));
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  res.json({ requests: list.slice(0, Number(limit)), total: list.length });
});

app.get("/api/requests/:id", (req, res) => {
  const r = state.requests.get(req.params.id);
  if (!r) return res.status(404).json({ error: `No request ${req.params.id}.` });
  const merged = r.mergedIds.map((id) => state.requests.get(id)).filter(Boolean);
  res.json({ request: r, merged });
});

app.post("/api/requests", async (req, res) => {
  const error = validate(req.body || {});
  if (error) return res.status(400).json({ error });
  const created = await ingest(req.body, io);
  const ahead = [...state.requests.values()].filter((r) => r.status === "new" && r.triage.priority <= created.triage.priority).length;
  res.status(201).json({ request: created, queuePosition: ahead });
});

app.patch("/api/requests/:id", requireAuth, (req, res) => {
  const r = state.requests.get(req.params.id);
  if (!r) return res.status(404).json({ error: `No request ${req.params.id}.` });
  const { teamId, status } = req.body || {};
  if (teamId) {
    const team = state.teams.get(teamId);
    if (!team) return res.status(400).json({ error: `Unknown team ${teamId}.` });
    if (team.status !== "available") return res.status(409).json({ error: `${team.name} is already on a mission.` });
    assign(io, r, team);
  } else if (status) {
    if (!["new", "assigned", "enroute", "rescued"].includes(status)) return res.status(400).json({ error: "Unknown status." });
    const team = r.team ? state.teams.get(r.team) : null;
    if (team && (status === "enroute" || status === "rescued")) advance(io, r, team, status);
    else {
      r.status = status;
      if (status === "new" && team) { team.status = "available"; team.ticket = null; r.team = null; io.emit("team:update", team); }
      persist(r);
      io.emit("request:update", r);
    }
  }
  res.json({ request: r });
});

// ---------- teams, stats, feed ----------
app.get("/api/teams", (_req, res) => res.json({ teams: [...state.teams.values()], resources: state.resources, source: state.core ? "core" : "builtin" }));
app.get("/api/stats", (_req, res) => res.json(computeStats()));
app.get("/api/feed", (_req, res) => res.json({ feed: state.feed.slice(0, 40) }));
app.get("/api/ops", (_req, res) => res.json(metrics.snapshot()));

app.post("/api/sitrep", async (_req, res) => {
  const stats = computeStats();
  let text;
  try {
    const r = await fetch(`${TRIAGE_URL}/sitrep`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(stats), signal: AbortSignal.timeout(1500) });
    text = await r.json();
  } catch {
    text = null;
  }
  res.json({ generatedAt: Date.now(), stats, report: text });
});

// ---------- simulation (demo) ----------
app.post("/api/sim/surge", requireAuth, (req, res) => {
  const count = Math.min(1000, Math.max(10, Number(req.body?.count) || 500));
  res.json(surge(io, count, Math.max(15, Math.min(90, Number(req.body?.seconds) || 45))));
});
app.post("/api/sim/settings", requireAuth, (req, res) => {
  if (typeof req.body?.ambient === "boolean") state.ambient = req.body.ambient;
  if (typeof req.body?.fieldSim === "boolean") state.fieldSim = req.body.fieldSim;
  res.json({ ambient: state.ambient, fieldSim: state.fieldSim });
});
app.post("/api/sim/reset", requireAuth, async (_req, res) => {
  for (const t of state.teams.values()) { t.status = "available"; t.ticket = null; }
  const n = await seed(io);
  io.emit("reset", { count: n });
  res.json({ seeded: n });
});

io.on("connection", (socket) => {
  socket.emit("hello", { feed: state.feed.slice(0, 30), surge: state.surge || null });
});
setInterval(() => io.emit("ops", metrics.snapshot()), 1000);
setInterval(() => io.emit("stats", computeStats()), 3000);

// ---------- boot ----------
(async () => {
  await connectMongo();
  const roster = await loadRoster();
  state.fieldSim = true;
  const loaded = await loadFromMongo();
  if (loaded < 20 || process.env.RESEED === "1") {
    const n = await seed(io);
    console.log(`[intake] seeded ${n} synthetic requests`);
  } else {
    console.log(`[intake] loaded ${loaded} requests from MongoDB`);
  }
  for (const r of state.requests.values()) {
    if (r.team && r.status !== "rescued" && r.status !== "merged" && state.teams.has(r.team)) {
      const t = state.teams.get(r.team);
      t.status = r.status; t.ticket = r.id;
    }
  }
  pushFeed({ kind: "system", text: `Intake online · roster from ${roster} · store ${state.mongo ? "MongoDB" : "memory"}` });
  if (AMBIENT) startAmbient(io);
  server.listen(PORT, () => console.log(`[intake] listening on :${PORT}`));
})();
