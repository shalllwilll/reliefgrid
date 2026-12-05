#!/usr/bin/env node
// Load generator: fires synthetic Kerala pleas at the intake API on a rising and
// falling curve, the way requests arrived when the water peaked.
//   node scripts/surge.mjs --count 500 --seconds 45 --url http://127.0.0.1:4000
import { generatePlea, duplicateOf } from "../shared/generator.js";

const opt = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((p) => p.trim().split(/\s+/)));
const COUNT = Number(opt.count || 500);
const SECONDS = Number(opt.seconds || 45);
const URL = (opt.url || "http://127.0.0.1:4000").replace(/\/$/, "");

const weights = Array.from({ length: SECONDS }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / SECONDS) ** 1.5);
const sum = weights.reduce((a, b) => a + b, 0);
const recent = [];
let sent = 0, ok = 0, failed = 0, merged = 0;
const byP = { P1: 0, P2: 0, P3: 0, P4: 0 };
const lat = [];

async function post() {
  const body = recent.length > 5 && Math.random() < 0.14 ? duplicateOf(recent[Math.floor(Math.random() * recent.length)]) : generatePlea();
  if (!body.duplicateOf) { recent.push(body); if (recent.length > 40) recent.shift(); }
  const t0 = performance.now();
  try {
    const r = await fetch(`${URL}/api/requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    lat.push(performance.now() - t0);
    if (!r.ok) { failed += 1; return; }
    ok += 1;
    if (j.request.status === "merged") merged += 1; else byP[j.request.triage.priority] += 1;
  } catch { failed += 1; }
}

try { await fetch(`${URL}/api/health`); } catch { console.error(`Cannot reach ${URL}. Start the services first (npm run demo).`); process.exit(1); }
console.log(`Surge: ${COUNT} synthetic pleas over ${SECONDS}s → ${URL}\n`);
const pending = [];
for (let s = 0; s < SECONDS && sent < COUNT; s++) {
  const n = Math.round((weights[s] / sum) * COUNT);
  for (let i = 0; i < n && sent < COUNT; i++) { sent += 1; pending.push(new Promise((r) => setTimeout(() => post().then(r), Math.random() * 1000))); }
  process.stdout.write(`\r  t=${String(s + 1).padStart(3)}s  sent ${String(sent).padStart(4)}  ${"█".repeat(Math.round(n / 2))}`.padEnd(90));
  await new Promise((r) => setTimeout(r, 1000));
}
await Promise.all(pending);
lat.sort((a, b) => a - b);
const p = (q) => (lat.length ? Math.round(lat[Math.min(lat.length - 1, Math.floor(lat.length * q))]) : 0);
console.log(`\n\nDone. ${ok} accepted, ${failed} failed, ${merged} merged as duplicates.`);
console.log(`Priorities: P1 ${byP.P1} · P2 ${byP.P2} · P3 ${byP.P3} · P4 ${byP.P4}`);
console.log(`Round-trip latency: p50 ${p(0.5)} ms · p95 ${p(0.95)} ms`);
