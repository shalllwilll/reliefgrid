// Live operational metrics. Request rate and triage latency are measured;
// pod replica counts are a simulated HPA (min 2, max 10, target ~60 req/s per pod)
// until the stack runs on Kubernetes. The UI labels them as simulated.
const intakes = []; // timestamps
const latencies = []; // { ms, engine, at }

const replicas = { intake: 2, triage: 2 };

export const metrics = {
  recordIntake() { intakes.push(Date.now()); },
  recordLatency(ms, engine) { latencies.push({ ms, engine, at: Date.now() }); },
  snapshot() {
    const now = Date.now();
    while (intakes.length && intakes[0] < now - 60000) intakes.shift();
    while (latencies.length && latencies[0].at < now - 60000) latencies.shift();
    const last10 = intakes.filter((t) => t > now - 10000).length / 10;
    const recent = latencies.filter((l) => l.at > now - 15000).map((l) => l.ms).sort((a, b) => a - b);
    const p95 = recent.length ? recent[Math.floor(recent.length * 0.95) - (recent.length > 1 ? 1 : 0)] : null;
    const fallback = latencies.filter((l) => l.at > now - 15000 && l.engine === "fallback").length;

    // Simulated HPA: scale up quickly, scale down slowly (like the real controller).
    for (const svc of ["intake", "triage"]) {
      const perPod = svc === "intake" ? 4 : 3;
      const desired = Math.max(2, Math.min(10, Math.ceil(last10 / perPod)));
      if (desired > replicas[svc]) replicas[svc] = Math.min(desired, replicas[svc] + 2);
      else if (desired < replicas[svc] && Math.random() < 0.15) replicas[svc] -= 1;
    }
    const cpu = Math.min(98, Math.round(12 + (last10 / (replicas.intake * 4)) * 60 + Math.random() * 4));
    return {
      at: now,
      rps: Math.round(last10 * 10) / 10,
      perMinute: intakes.length,
      triageP95: p95 != null ? Math.round(p95) : null,
      fallbackCalls: fallback,
      replicas: { ...replicas },
      cpu,
      simulated: { replicas: true, cpu: true },
    };
  },
};
