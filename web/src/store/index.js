import { configureStore, createSlice, createSelector } from "@reduxjs/toolkit";
import { sortQueue } from "../lib/priority.js";

const requests = createSlice({
  name: "requests",
  initialState: { byId: {}, version: 0 },
  reducers: {
    hydrate(state, { payload }) {
      state.byId = {};
      for (const r of payload) state.byId[r.id] = r;
      state.version += 1;
    },
    upsert(state, { payload }) {
      state.byId[payload.id] = { ...state.byId[payload.id], ...payload };
      state.version += 1;
    },
    upsertMany(state, { payload }) {
      for (const r of payload) state.byId[r.id] = { ...state.byId[r.id], ...r };
      state.version += 1;
    },
  },
});

const teams = createSlice({
  name: "teams",
  initialState: { byId: {}, resources: [], source: null },
  reducers: {
    hydrate(state, { payload }) {
      state.byId = {};
      for (const t of payload.teams) state.byId[t.id] = t;
      if (payload.resources) state.resources = payload.resources;
      state.source = payload.source || state.source;
    },
    upsert(state, { payload }) {
      state.byId[payload.id] = { ...state.byId[payload.id], ...payload };
    },
  },
});

const live = createSlice({
  name: "live",
  initialState: { stats: null, ops: null, opsHistory: [], feed: [], surge: null },
  reducers: {
    stats(state, { payload }) { state.stats = payload; },
    ops(state, { payload }) {
      state.ops = payload;
      state.opsHistory.push({ at: payload.at, rps: payload.rps, p95: payload.triageP95, intake: payload.replicas?.intake, triage: payload.replicas?.triage, cpu: payload.cpu });
      if (state.opsHistory.length > 90) state.opsHistory.shift();
    },
    feed(state, { payload }) {
      if (Array.isArray(payload)) state.feed = payload.slice(0, 60);
      else { state.feed.unshift(payload); if (state.feed.length > 60) state.feed.pop(); }
    },
    surge(state, { payload }) { state.surge = payload; },
  },
});

const session = createSlice({
  name: "session",
  initialState: {
    mode: "connecting", // connecting | live | sim
    reconnecting: false,
    services: { intake: false, triage: false, core: false, mongo: false },
    token: localStorage.getItem("rg.token"),
    user: JSON.parse(localStorage.getItem("rg.user") || "null"),
    loginOpen: false,
    paletteOpen: false,
  },
  reducers: {
    mode(state, { payload }) { state.mode = payload; state.reconnecting = false; },
    reconnecting(state, { payload }) { state.reconnecting = payload; },
    services(state, { payload }) { state.services = { ...state.services, ...payload }; },
    signedIn(state, { payload }) {
      state.token = payload.token; state.user = payload.user; state.loginOpen = false;
      localStorage.setItem("rg.token", payload.token); localStorage.setItem("rg.user", JSON.stringify(payload.user));
    },
    signOut(state) {
      state.token = null; state.user = null;
      localStorage.removeItem("rg.token"); localStorage.removeItem("rg.user");
    },
    loginOpen(state, { payload }) { state.loginOpen = payload; },
    paletteOpen(state, { payload }) { state.paletteOpen = payload; },
  },
});

const ui = createSlice({
  name: "ui",
  initialState: {
    selectedId: null,
    filters: { priorities: [], status: "open", district: "", q: "" },
    flyTo: null,
  },
  reducers: {
    select(state, { payload }) { state.selectedId = payload; },
    filters(state, { payload }) { state.filters = { ...state.filters, ...payload }; },
    flyTo(state, { payload }) { state.flyTo = payload ? { ...payload, at: Date.now() } : null; },
  },
});

export const actions = {
  requests: requests.actions,
  teams: teams.actions,
  live: live.actions,
  session: session.actions,
  ui: ui.actions,
};

export const store = configureStore({
  reducer: { requests: requests.reducer, teams: teams.reducer, live: live.reducer, session: session.reducer, ui: ui.reducer },
  middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
});

// ---------- selectors ----------
export const selectAll = createSelector([(s) => s.requests.byId], (byId) => Object.values(byId));
export const selectPrimary = createSelector([selectAll], (all) => all.filter((r) => r.status !== "merged"));
export const selectOpen = createSelector([selectPrimary], (list) => list.filter((r) => r.status !== "rescued"));
export const selectTeams = createSelector([(s) => s.teams.byId], (byId) => Object.values(byId).sort((a, b) => a.id.localeCompare(b.id)));

export const selectQueue = createSelector([selectPrimary, (s) => s.ui.filters], (list, f) => {
  const needle = f.q.trim().toLowerCase();
  return list
    .filter((r) => {
      if (f.status === "open" && (r.status === "rescued")) return false;
      if (f.status !== "open" && f.status !== "all" && r.status !== f.status) return false;
      if (f.priorities.length && !f.priorities.includes(r.triage.priority)) return false;
      if (f.district && r.district !== f.district) return false;
      if (needle && !`${r.id} ${r.message} ${r.place} ${r.district} ${r.name}`.toLowerCase().includes(needle)) return false;
      return true;
    })
    .sort((a, b) => {
      // Awaiting dispatch first, then in-progress, then rescued.
      const order = { new: 0, assigned: 1, enroute: 1, rescued: 2 };
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return sortQueue(a, b);
    });
});

export const selectSelected = (s) => (s.ui.selectedId ? s.requests.byId[s.ui.selectedId] : null);
