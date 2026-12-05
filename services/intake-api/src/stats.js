// Aggregates for the dashboard, analytics and situation report.
import { computeStats as compute } from "../../../shared/stats.js";
import { state } from "./store.js";

export function computeStats() {
  return compute(state.requests.values(), state.teams.values());
}
