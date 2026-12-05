#!/usr/bin/env node
// Runs the same checks as CI on this machine and records the results for the
// Ops screen (web/src/data/checks.json). Docker and deploy stages are left as
// "not run" unless the tools exist.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PY = path.join(ROOT, ".venv/bin/python");
const sh = (cmd, args, cwd) => {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: path.join(ROOT, cwd), encoding: "utf8" });
  return { ok: r.status === 0, out: `${r.stdout}\n${r.stderr}`, secs: ((Date.now() - t0) / 1000).toFixed(1) };
};

const results = [];
const pylint = sh(PY, ["-m", "pylint", "triage", "server.py"], "services/triage");
const eslint = sh(path.join(ROOT, "web/node_modules/.bin/eslint"), ["src"], "web");
const score = pylint.out.match(/rated at ([\d.]+\/10)/)?.[1];
results.push({ id: "lint", ok: pylint.ok && eslint.ok, detail: `pylint ${score || "failed"} · eslint ${eslint.ok ? "clean" : "errors"}` });

const pytest = sh(PY, ["-m", "pytest", "-q"], "services/triage");
const passed = pytest.out.match(/(\d+) passed/)?.[1];
const djcheck = sh(PY, ["manage.py", "check"], "services/core");
results.push({ id: "test", ok: pytest.ok && djcheck.ok, detail: `${passed || 0} pytest passed · django check ${djcheck.ok ? "ok" : "failed"}` });

const build = sh(path.join(ROOT, "web/node_modules/.bin/vite"), ["build", "--logLevel", "error"], "web");
results.push({ id: "build", ok: build.ok, detail: build.ok ? `vite build ok in ${build.secs}s` : "vite build failed" });

const docker = spawnSync("docker", ["--version"]).status === 0;
results.push({ id: "images", ok: null, detail: docker ? "Docker found; run docker compose to build" : "Docker not installed on this machine" });

writeFileSync(path.join(ROOT, "web/src/data/checks.json"), `${JSON.stringify({ ranAt: Date.now(), checks: results }, null, 2)}\n`);
for (const r of results) console.log(`${r.ok === true ? "✓" : r.ok === false ? "✗" : "–"} ${r.id.padEnd(7)} ${r.detail}`);
process.exit(results.some((r) => r.ok === false) ? 1 : 0);
