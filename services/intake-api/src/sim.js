// Demo simulation: seed history, ambient trickle, surge bursts and field updates.
// Everything produced here is marked synthetic.
import { generatePlea, duplicateOf } from "../../../shared/generator.js";
import { state, pushFeed, persist, resetMongo } from "./store.js";
import { ingest } from "./pipeline.js";
import { syncAssignment } from "./core.js";

const recent = [];
function nextPlea() {
  if (recent.length > 5 && Math.random() < 0.14) return duplicateOf(recent[Math.floor(Math.random() * recent.length)]);
  const p = generatePlea();
  recent.push(p);
  if (recent.length > 40) recent.shift();
  return p;
}

export async function seed(io, count = 150) {
  state.requests.clear();
  await resetMongo();
  const now = Date.now();
  const made = [];
  for (let i = 0; i < count; i++) {
    const createdAt = now - Math.round(((count - i) / count) * 6 * 3600 * 1000 * (0.6 + Math.random() * 0.4));
    made.push(await ingest(nextPlea(), io, { createdAt, quiet: true }));
  }
  // Give history realistic progress: older requests are more likely handled.
  const teams = [...state.teams.values()];
  for (const r of made) {
    if (r.status === "merged") continue;
    const ageH = (now - r.createdAt) / 3600000;
    const roll = Math.random();
    if (ageH > 1.5 && roll < 0.55 + (r.triage.priority === "P1" ? 0.3 : 0)) {
      r.status = "rescued";
      r.team = teams[Math.floor(Math.random() * teams.length)].id;
      r.assignedAt = r.createdAt + (8 + Math.random() * 30) * 60000;
      r.rescuedAt = r.assignedAt + (15 + Math.random() * 60) * 60000;
      persist(r);
    }
  }
  return made.length;
}

let ambientTimer = null;
export function startAmbient(io) {
  stopAmbient();
  const tick = async () => {
    if (state.ambient) await ingest(nextPlea(), io);
    ambientTimer = setTimeout(tick, 5000 + Math.random() * 7000);
  };
  state.ambient = true;
  ambientTimer = setTimeout(tick, 4000);
}
export function stopAmbient() {
  if (ambientTimer) clearTimeout(ambientTimer);
}

export function surge(io, count = 500, durationSec = 45) {
  if (state.surge?.active) return state.surge;
  const surgeState = { active: true, total: count, sent: 0, startedAt: Date.now(), durationSec };
  state.surge = surgeState;
  io.emit("surge", surgeState);
  io.emit("feed", pushFeed({ kind: "surge", text: `Surge test started: ${count} synthetic pleas over ${durationSec}s` }));
  // Ramp up, peak, then tail off, like a real flood of messages.
  const weights = Array.from({ length: durationSec }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / durationSec) ** 1.5);
  const sum = weights.reduce((a, b) => a + b, 0);
  const perSecond = weights.map((w) => Math.round((w / sum) * count));
  let second = 0;
  const timer = setInterval(() => {
    const n = perSecond[second] || 0;
    for (let i = 0; i < n && surgeState.sent < count; i++) {
      surgeState.sent += 1;
      setTimeout(() => ingest(nextPlea(), io).catch(() => {}), Math.random() * 1000);
    }
    io.emit("surge", surgeState);
    second += 1;
    if (second >= durationSec || surgeState.sent >= count) {
      clearInterval(timer);
      surgeState.active = false;
      surgeState.endedAt = Date.now();
      io.emit("surge", surgeState);
      io.emit("feed", pushFeed({ kind: "surge", text: `Surge test complete: ${surgeState.sent} pleas ingested` }));
    }
  }, 1000);
  return surgeState;
}

// Field updates: assigned -> en route -> rescued, then the team is free again.
export function assign(io, req, team) {
  req.status = "assigned";
  req.team = team.id;
  req.assignedAt = Date.now();
  team.status = "assigned";
  team.ticket = req.id;
  persist(req);
  syncAssignment(team.id, req.id, "assigned");
  io.emit("request:update", req);
  io.emit("team:update", team);
  io.emit("feed", pushFeed({ kind: "assigned", id: req.id, text: `${team.name} assigned to ${req.id}` }));
  if (!state.fieldSim) return;
  setTimeout(() => advance(io, req, team, "enroute"), 6000 + Math.random() * 8000);
}

export function advance(io, req, team, status) {
  if (req.team !== team.id || req.status === "rescued") return;
  req.status = status;
  if (status === "rescued") {
    req.rescuedAt = Date.now();
    team.status = "available";
    team.ticket = null;
  } else {
    team.status = status;
  }
  persist(req);
  syncAssignment(team.id, req.id, status);
  io.emit("request:update", req);
  io.emit("team:update", team);
  io.emit("feed", pushFeed({ kind: status, id: req.id, text: status === "rescued" ? `${req.id} rescued by ${team.name} (${req.people || 1} people)` : `${team.name} en route to ${req.id}` }));
  if (status === "enroute" && state.fieldSim) setTimeout(() => advance(io, req, team, "rescued"), 12000 + Math.random() * 15000);
}
