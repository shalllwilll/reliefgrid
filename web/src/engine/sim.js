// Browser demo engine: a faithful, offline copy of the intake pipeline.
// Used automatically when the services are unreachable. Everything is synthetic
// and the UI shows a SIMULATED badge while it runs.
import { triage, dedupe } from "@shared/triage.js";
import { generatePlea, duplicateOf, TEAMS, RESOURCES } from "@shared/generator.js";
import { computeStats } from "@shared/stats.js";

const RANK = { P1: 1, P2: 2, P3: 3, P4: 4 };

export function createSimEngine(emit) {
  const requests = new Map();
  const teams = new Map(TEAMS.map((t) => [t.id, { ...t, status: "available", ticket: null }]));
  const resources = RESOURCES.map((r) => ({ ...r }));
  const feed = [];
  const intakes = [];
  const latencies = [];
  const replicas = { intake: 2, triage: 2 };
  const recent = [];
  let seq = 1000;
  let surge = null;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  function pushFeed(item) {
    const e = { at: Date.now(), ...item };
    feed.unshift(e); feed.length = Math.min(feed.length, 80);
    emit("feed", e);
  }

  function nextPlea() {
    if (recent.length > 5 && Math.random() < 0.14) return duplicateOf(recent[Math.floor(Math.random() * recent.length)]);
    const p = generatePlea();
    recent.push(p); if (recent.length > 40) recent.shift();
    return p;
  }

  function ingest(body, { createdAt = Date.now(), quiet = false } = {}) {
    const t0 = performance.now();
    seq += 1;
    const base = { id: `RG-${seq}`, createdAt, name: body.name || "Unknown", phone: body.phone || "", message: String(body.message).trim(), people: Number(body.people) || null, place: body.place || null, district: body.district || null, lat: Number(body.lat), lon: Number(body.lon), source: body.source || "web", synthetic: body.synthetic !== false };
    const tri = triage(base.message, base.people);
    const cands = [...requests.values()].filter((r) => r.status !== "merged" && r.status !== "rescued").slice(-200).map(({ id, phone, lat, lon, message }) => ({ id, phone, lat, lon, message }));
    const match = cands.length ? dedupe(base, cands) : null;
    latencies.push({ ms: performance.now() - t0 + 4 + Math.random() * 6, at: Date.now() });
    intakes.push(Date.now());
    const req = { ...base, triage: tri, status: "new", reports: 1, mergedIds: [], duplicateOf: null, dedupe: null, team: null };
    if (match && requests.has(match.id)) {
      const orig = requests.get(match.id);
      req.status = "merged"; req.duplicateOf = orig.id; req.dedupe = match;
      orig.reports += 1; orig.mergedIds = [...orig.mergedIds, req.id];
      if (RANK[tri.priority] < RANK[orig.triage.priority]) orig.triage = { ...tri, escalatedFrom: orig.triage.priority };
      requests.set(req.id, req);
      if (!quiet) {
        emit("request:merged", { request: req, into: { ...orig } });
        pushFeed({ kind: "merged", id: req.id, into: orig.id, text: `${req.id} merged into ${orig.id} (${match.signals.join(", ")})` });
      }
      return req;
    }
    requests.set(req.id, req);
    if (!quiet) {
      emit("request:new", req);
      pushFeed({ kind: "new", id: req.id, priority: tri.priority, text: `${req.id} · ${tri.priority} · ${req.place || req.district}` });
    }
    return req;
  }

  function seed(count = 150) {
    const now = Date.now();
    const list = TEAMS;
    for (let i = 0; i < count; i++) {
      const createdAt = now - Math.round(((count - i) / count) * 6 * 3600 * 1000 * (0.6 + Math.random() * 0.4));
      const r = ingest(nextPlea(), { createdAt, quiet: true });
      if (r.status === "merged") continue;
      const ageH = (now - createdAt) / 3600000;
      if (ageH > 1.5 && Math.random() < 0.55 + (r.triage.priority === "P1" ? 0.3 : 0)) {
        r.status = "rescued"; r.team = list[Math.floor(Math.random() * list.length)].id;
        r.assignedAt = createdAt + (8 + Math.random() * 30) * 60000;
        r.rescuedAt = r.assignedAt + (15 + Math.random() * 60) * 60000;
      }
    }
    pushFeed({ kind: "system", text: "Demo engine online · services unreachable, running in the browser" });
  }

  function advance(req, team, status) {
    if (req.team !== team.id || req.status === "rescued") return;
    req.status = status;
    if (status === "rescued") { req.rescuedAt = Date.now(); team.status = "available"; team.ticket = null; } else team.status = status;
    emit("request:update", { ...req }); emit("team:update", { ...team });
    pushFeed({ kind: status, id: req.id, text: status === "rescued" ? `${req.id} rescued by ${team.name} (${req.people || 1} people)` : `${team.name} en route to ${req.id}` });
    if (status === "enroute") later(() => advance(req, team, "rescued"), 12000 + Math.random() * 15000);
  }

  function snapshot() {
    const now = Date.now();
    while (intakes.length && intakes[0] < now - 60000) intakes.shift();
    while (latencies.length && latencies[0].at < now - 60000) latencies.shift();
    const last10 = intakes.filter((t) => t > now - 10000).length / 10;
    const recentLat = latencies.filter((l) => l.at > now - 15000).map((l) => l.ms).sort((a, b) => a - b);
    for (const svc of ["intake", "triage"]) {
      const desired = Math.max(2, Math.min(10, Math.ceil(last10 / (svc === "intake" ? 4 : 3))));
      if (desired > replicas[svc]) replicas[svc] = Math.min(desired, replicas[svc] + 2);
      else if (desired < replicas[svc] && Math.random() < 0.15) replicas[svc] -= 1;
    }
    return { at: now, rps: Math.round(last10 * 10) / 10, perMinute: intakes.length, triageP95: recentLat.length ? Math.round(recentLat[Math.floor(recentLat.length * 0.95)] || recentLat.at(-1)) : null, fallbackCalls: 0, replicas: { ...replicas }, cpu: Math.min(98, Math.round(12 + (last10 / (replicas.intake * 4)) * 60 + Math.random() * 4)), simulated: { replicas: true, cpu: true } };
  }

  const engine = {
    mode: "sim",
    start() {
      seed();
      const tick = () => { ingest(nextPlea()); later(tick, 5000 + Math.random() * 7000); };
      later(tick, 3000);
      const opsTimer = setInterval(() => emit("ops", snapshot()), 1000);
      const statsTimer = setInterval(() => emit("stats", engine.stats()), 3000);
      timers.add(opsTimer); timers.add(statsTimer);
      return {
        requests: [...requests.values()],
        teams: [...teams.values()],
        resources,
        feed: feed.slice(0, 30),
        stats: engine.stats(),
        services: { intake: false, triage: false, core: false, mongo: false },
      };
    },
    stop() { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); },
    stats: () => computeStats(requests.values(), teams.values()),
    async submit(body) {
      const r = ingest({ ...body, synthetic: false });
      const queuePosition = [...requests.values()].filter((x) => x.status === "new" && x.triage.priority <= r.triage.priority).length;
      return { request: r, queuePosition };
    },
    async preview(message) { return triage(message); },
    async assign(id, teamId) {
      const req = requests.get(id), team = teams.get(teamId);
      if (!req || !team) throw new Error("Unknown request or team.");
      if (team.status !== "available") throw new Error(`${team.name} is already on a mission.`);
      req.status = "assigned"; req.team = team.id; req.assignedAt = Date.now();
      team.status = "assigned"; team.ticket = req.id;
      emit("request:update", { ...req }); emit("team:update", { ...team });
      pushFeed({ kind: "assigned", id: req.id, text: `${team.name} assigned to ${req.id}` });
      later(() => advance(req, team, "enroute"), 6000 + Math.random() * 8000);
      return { request: { ...req } };
    },
    async setStatus(id, status) {
      const req = requests.get(id);
      const team = req?.team ? teams.get(req.team) : null;
      if (team && (status === "enroute" || status === "rescued")) advance(req, team, status);
      else if (req) {
        req.status = status;
        if (status === "new" && team) { team.status = "available"; team.ticket = null; req.team = null; emit("team:update", { ...team }); }
        emit("request:update", { ...req });
      }
      return { request: { ...req } };
    },
    async surge(count = 500, seconds = 45) {
      if (surge?.active) return surge;
      surge = { active: true, total: count, sent: 0, startedAt: Date.now(), durationSec: seconds };
      emit("surge", { ...surge });
      pushFeed({ kind: "surge", text: `Surge test started: ${count} synthetic pleas over ${seconds}s` });
      const weights = Array.from({ length: seconds }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / seconds) ** 1.5);
      const sum = weights.reduce((a, b) => a + b, 0);
      let s = 0;
      const step = () => {
        const n = Math.round((weights[s] / sum) * count);
        for (let i = 0; i < n && surge.sent < count; i++) { surge.sent += 1; later(() => ingest(nextPlea()), Math.random() * 1000); }
        emit("surge", { ...surge });
        s += 1;
        if (s >= seconds || surge.sent >= count) {
          surge.active = false; surge.endedAt = Date.now(); emit("surge", { ...surge });
          pushFeed({ kind: "surge", text: `Surge test complete: ${surge.sent} pleas ingested` });
        } else later(step, 1000);
      };
      step();
      return surge;
    },
    async reset() {
      requests.clear();
      teams.forEach((t) => { t.status = "available"; t.ticket = null; });
      seed();
      return { requests: [...requests.values()], teams: [...teams.values()] };
    },
    async sitrep() {
      const stats = engine.stats();
      return { generatedAt: Date.now(), stats, report: localSitrep(stats) };
    },
    async login(email, password) {
      if (email !== "coordinator@reliefgrid.demo" || password !== "relief2018") throw new Error("That email and password don't match a coordinator account.");
      return { token: "sim-token", user: { email, name: "District Coordinator", role: "coordinator" } };
    },
    async detail(id) {
      const r = requests.get(id);
      return { request: r, merged: (r?.mergedIds || []).map((m) => requests.get(m)).filter(Boolean) };
    },
  };
  return engine;
}

export function localSitrep(stats) {
  const by = stats.byPriority || {};
  const hot = (stats.hotspots || []).slice(0, 3);
  const summary = [
    `${stats.total} requests received; ${by.P1 || 0} critical (P1) and ${by.P2 || 0} high (P2).`,
    `${stats.rescued} requests marked rescued; ${stats.teamsOut} teams currently deployed.`,
    `${stats.merged} duplicate reports merged, saving coordinator time.`,
  ];
  if (hot.length) summary.push(`Hotspots: ${hot.map((h) => `${h.district} (${h.open} open)`).join(", ")}.`);
  const recommendations = [];
  const openP1 = (stats.openByPriority || by).P1 || 0;
  if (openP1 > stats.teamsOut) recommendations.push(`${openP1} critical requests are open with ${stats.teamsOut} teams out: request additional boats.`);
  if (hot.length) recommendations.push(`Prioritise ${hot[0].district}: highest open critical load.`);
  recommendations.push("Keep duplicate merging on to protect team capacity.");
  return { summary, recommendations };
}
