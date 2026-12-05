// Intake pipeline: triage (Flask, with JS fallback) -> dedupe -> store -> broadcast.
import { triage as localTriage, dedupe as localDedupe } from "../../../shared/triage.js";
import { TRIAGE_URL } from "./config.js";
import { state, nextId, persist, pushFeed } from "./store.js";
import { metrics } from "./metrics.js";

const RANK = { P1: 1, P2: 2, P3: 3, P4: 4 };

async function postJSON(url, body, ms = 900) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function runTriage(message, people) {
  const t0 = performance.now();
  try {
    const result = await postJSON(`${TRIAGE_URL}/triage`, { message, people });
    metrics.recordLatency(performance.now() - t0, "flask");
    return result;
  } catch {
    metrics.recordLatency(performance.now() - t0, "fallback");
    return { ...localTriage(message, people), engine: "fallback" };
  }
}

function candidatesFor(req) {
  const since = Date.now() - 6 * 3600 * 1000;
  const out = [];
  for (const r of state.requests.values()) {
    if (r.status === "merged" || r.status === "rescued" || r.createdAt < since) continue;
    if (Math.abs(r.lat - req.lat) > 0.02 || Math.abs(r.lon - req.lon) > 0.02) {
      if ((r.phone || "").replace(/\D/g, "").slice(-10) !== (req.phone || "").replace(/\D/g, "").slice(-10)) continue;
    }
    out.push({ id: r.id, phone: r.phone, lat: r.lat, lon: r.lon, message: r.message });
  }
  return out.slice(-200);
}

async function runDedupe(req) {
  const candidates = candidatesFor(req);
  if (!candidates.length) return null;
  try {
    const { match } = await postJSON(`${TRIAGE_URL}/dedupe`, { request: req, candidates });
    return match;
  } catch {
    return localDedupe(req, candidates);
  }
}

export function validate(body) {
  const message = String(body.message || "").trim();
  if (message.length < 8) return "Describe the situation in a few words (at least 8 characters).";
  if (message.length > 1000) return "Message is too long (1000 characters max).";
  const lat = Number(body.lat), lon = Number(body.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "A location is required.";
  return null;
}

export async function ingest(body, io, { createdAt = Date.now(), quiet = false } = {}) {
  const base = {
    id: nextId(),
    createdAt,
    name: String(body.name || "Unknown").slice(0, 60),
    phone: String(body.phone || "").slice(0, 20),
    message: String(body.message).trim(),
    people: Number(body.people) || null,
    place: body.place || null,
    district: body.district || null,
    lat: Number(body.lat),
    lon: Number(body.lon),
    source: body.source || "web",
    synthetic: Boolean(body.synthetic),
  };
  const [tri, match] = await Promise.all([runTriage(base.message, base.people), runDedupe(base)]);
  const req = { ...base, triage: tri, status: "new", reports: 1, mergedIds: [], duplicateOf: null, dedupe: null, team: null };
  metrics.recordIntake();

  if (match && state.requests.has(match.id)) {
    const orig = state.requests.get(match.id);
    req.status = "merged";
    req.duplicateOf = orig.id;
    req.dedupe = match;
    orig.reports += 1;
    orig.mergedIds.push(req.id);
    if (RANK[tri.priority] < RANK[orig.triage.priority]) {
      orig.triage = { ...tri, escalatedFrom: orig.triage.priority };
    }
    orig.updatedAt = Date.now();
    state.requests.set(req.id, req);
    persist(req); persist(orig);
    if (!quiet) {
      io.emit("request:merged", { request: req, into: orig });
      io.emit("feed", pushFeed({ kind: "merged", id: req.id, into: orig.id, text: `${req.id} merged into ${orig.id} (${match.signals.join(", ")})` }));
    }
    return req;
  }

  state.requests.set(req.id, req);
  persist(req);
  if (!quiet) {
    io.emit("request:new", req);
    io.emit("feed", pushFeed({ kind: "new", id: req.id, priority: tri.priority, text: `${req.id} · ${tri.priority} · ${req.place || req.district}` }));
  }
  return req;
}
