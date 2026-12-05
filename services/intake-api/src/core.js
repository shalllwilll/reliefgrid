// Thin client for the Django core service (teams, resources, assignments).
// Falls back to the built-in roster when core is unavailable.
import { CORE_URL } from "./config.js";
import { TEAMS, RESOURCES } from "../../../shared/generator.js";
import { state } from "./store.js";

async function call(path, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 1200);
  try {
    const res = await fetch(`${CORE_URL}${path}`, { ...opts, headers: { "Content-Type": "application/json" }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function loadRoster() {
  try {
    const [{ teams }, { resources }] = await Promise.all([call("/api/teams"), call("/api/resources")]);
    for (const t of teams) state.teams.set(t.id, { ...t, status: t.status || "available", ticket: t.ticket || null });
    state.resources = resources;
    state.core = true;
    return "core";
  } catch {
    for (const t of TEAMS) state.teams.set(t.id, { ...t, status: "available", ticket: null });
    state.resources = RESOURCES.map((r) => ({ ...r }));
    state.core = false;
    return "builtin";
  }
}

export async function syncAssignment(teamId, ticket, status) {
  try {
    await call("/api/assignments", { method: "POST", body: JSON.stringify({ team: teamId, ticket, status }) });
    state.core = true;
  } catch {
    state.core = false;
  }
}

export async function coreHealth() {
  try {
    await call("/api/health");
    state.core = true;
    return true;
  } catch {
    state.core = false;
    return false;
  }
}
