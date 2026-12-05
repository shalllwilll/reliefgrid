// Pure aggregate computation shared by the intake API and the browser demo engine.
export function computeStats(requests, teams, now = Date.now()) {
  const all = [...requests];
  const primary = all.filter((r) => r.status !== "merged");
  const open = primary.filter((r) => r.status !== "rescued");
  const byPriority = { P1: 0, P2: 0, P3: 0, P4: 0 };
  const openByPriority = { P1: 0, P2: 0, P3: 0, P4: 0 };
  const byStatus = { new: 0, assigned: 0, enroute: 0, rescued: 0 };
  const districts = {};
  const emotions = { anger: 0, disgust: 0, fear: 0, joy: 0, sadness: 0 };
  const needs = {};
  const sources = {};
  const responseMins = [];

  for (const r of primary) {
    const p = r.triage.priority;
    byPriority[p] += 1;
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    sources[r.source] = (sources[r.source] || 0) + 1;
    for (const n of r.triage.needs || []) needs[n] = (needs[n] || 0) + 1;
    for (const [e, v] of Object.entries(r.triage.emotions || {})) emotions[e] += v;
    const d = r.district || "Unknown";
    districts[d] ||= { district: d, total: 0, open: 0, critical: 0, people: 0 };
    districts[d].total += 1;
    districts[d].people += r.people || 0;
    if (r.status !== "rescued") {
      districts[d].open += 1;
      openByPriority[p] += 1;
      if (p === "P1") districts[d].critical += 1;
    }
    if (r.rescuedAt) responseMins.push((r.rescuedAt - r.createdAt) / 60000);
  }

  // Requests per 10-minute bucket over the last 6 hours, split by priority.
  const bucketMs = 10 * 60000;
  const buckets = Array.from({ length: 36 }, (_, i) => ({ t: now - (35 - i) * bucketMs, P1: 0, P2: 0, P3: 0, P4: 0, total: 0 }));
  for (const r of primary) {
    const idx = 35 - Math.floor((now - r.createdAt) / bucketMs);
    if (idx >= 0 && idx < 36) { buckets[idx][r.triage.priority] += 1; buckets[idx].total += 1; }
  }

  teams = [...teams];
  const peopleWaiting = open.reduce((a, r) => a + (r.people || 1), 0);
  const peopleRescued = primary.filter((r) => r.status === "rescued").reduce((a, r) => a + (r.people || 1), 0);
  responseMins.sort((a, b) => a - b);
  return {
    total: primary.length,
    reports: all.length,
    merged: all.length - primary.length,
    open: open.length,
    byPriority,
    openByPriority,
    byStatus,
    rescued: byStatus.rescued || 0,
    peopleWaiting,
    peopleRescued,
    teamsOut: teams.filter((t) => t.status !== "available").length,
    teamsTotal: teams.length,
    hotspots: Object.values(districts).sort((a, b) => b.critical - a.critical || b.open - a.open),
    timeline: buckets,
    emotions,
    needs,
    sources,
    responseMins: {
      median: responseMins.length ? Math.round(responseMins[Math.floor(responseMins.length / 2)]) : null,
      samples: responseMins.slice(-300).map((m) => Math.round(m)),
    },
  };
}
