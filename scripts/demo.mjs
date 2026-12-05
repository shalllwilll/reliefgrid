#!/usr/bin/env node
// One command for the live demo: starts the triage (Flask), core (Django) and
// intake (Express) services plus the web app, waits until each is healthy, then
// opens the browser. Ctrl+C stops everything.
//
//   npm run demo          production build of the web app (no mid-demo reloads)
//   npm run demo -- --dev Vite dev server with hot reload
//   npm run demo -- --keep-data   keep requests already in MongoDB
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const DEV = args.has("--dev");
const PY = path.join(ROOT, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const C = { dim: "\x1b[2m", red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m", blue: "\x1b[34m", magenta: "\x1b[35m", cyan: "\x1b[36m", reset: "\x1b[0m", bold: "\x1b[1m" };
const children = [];

function fail(msg) { console.error(`${C.red}✗ ${msg}${C.reset}`); process.exit(1); }
function info(msg) { console.log(`${C.cyan}›${C.reset} ${msg}`); }

const portOpen = (port) => new Promise((res) => {
  const s = net.connect(port, "127.0.0.1");
  s.once("connect", () => { s.destroy(); res(true); });
  s.once("error", () => res(false));
});

async function healthy(url) {
  try { return (await fetch(url, { signal: AbortSignal.timeout(1000) })).ok; } catch { return false; }
}

async function waitFor(name, url, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await healthy(url)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(`${C.yellow}! ${name} did not answer ${url} within ${ms / 1000}s. The web app will fall back where it can.${C.reset}`);
  return false;
}

function run(name, color, cmd, argv, opts = {}) {
  const child = spawn(cmd, argv, { cwd: opts.cwd || ROOT, env: { ...process.env, ...opts.env }, stdio: ["ignore", "pipe", "pipe"] });
  const tag = `${color}${name.padEnd(7)}${C.reset}${C.dim}│${C.reset} `;
  // Hide routine access logs (2xx/3xx) so warnings and errors stay readable on stage.
  const quiet = (l) => /"(GET|POST|PATCH|PUT|DELETE) .* HTTP\/1\.[01]" [23]\d\d/.test(l) || /development server|Debug mode|Press CTRL\+C|Running on/.test(l);
  const pipe = (stream) => stream.on("data", (d) => String(d).split("\n").filter((l) => l && !quiet(l)).forEach((l) => console.log(tag + l)));
  pipe(child.stdout); pipe(child.stderr);
  child.on("exit", (code) => { if (code && !shuttingDown) console.log(`${color}${name}${C.reset} exited with code ${code}`); });
  children.push(child);
  return child;
}

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${C.dim}Stopping services…${C.reset}`);
  for (const c of children) c.kill("SIGTERM");
  setTimeout(() => process.exit(0), 600);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// ---------- preflight ----------
if (!existsSync(PY)) fail("Python environment missing. Run: npm run setup");
for (const dir of ["services/intake-api", "web"]) if (!existsSync(path.join(ROOT, dir, "node_modules"))) fail(`Node modules missing in ${dir}. Run: npm run setup`);

console.log(`\n${C.bold}ReliefGrid demo${C.reset} ${C.dim}(${DEV ? "dev server" : "production build"})${C.reset}\n`);
const mongo = await portOpen(27017);
if (!mongo) console.log(`${C.yellow}! MongoDB is not running on :27017. The intake API will keep requests in memory.\n  Start it with: brew services start mongodb-community${C.reset}`);
else info("MongoDB is up on :27017");

// ---------- services ----------
const services = [
  { name: "triage", color: C.magenta, port: 5001, health: "http://127.0.0.1:5001/health", start: () => run("triage", C.magenta, PY, ["server.py"], { cwd: path.join(ROOT, "services/triage") }) },
  { name: "core", color: C.yellow, port: 8001, health: "http://127.0.0.1:8001/api/health", start: () => run("core", C.yellow, PY, ["manage.py", "runserver", "127.0.0.1:8001", "--noreload"], { cwd: path.join(ROOT, "services/core") }) },
];
for (const s of services) {
  if (await healthy(s.health)) { info(`${s.name} already running on :${s.port}, reusing it`); continue; }
  if (await portOpen(s.port)) fail(`Port ${s.port} is busy with something else. Free it and try again.`);
  s.start();
}
await Promise.all(services.map((s) => waitFor(s.name, s.health)));

if (await healthy("http://127.0.0.1:4000/api/health")) info("intake already running on :4000, reusing it");
else {
  if (await portOpen(4000)) fail("Port 4000 is busy with something else.");
  run("intake", C.blue, process.execPath, ["src/server.js"], { cwd: path.join(ROOT, "services/intake-api"), env: { RESEED: args.has("--keep-data") ? "0" : "1" } });
}
await waitFor("intake", "http://127.0.0.1:4000/api/health");

// ---------- web ----------
const VITE = path.join(ROOT, "web", "node_modules", ".bin", "vite");
if (await portOpen(5173)) fail("Port 5173 is busy. Close the other web server and try again.");
if (!DEV) {
  info("Building the web app…");
  const b = spawnSync(VITE, ["build", "--logLevel", "warn"], { cwd: path.join(ROOT, "web"), stdio: "inherit" });
  if (b.status !== 0) fail("Web build failed.");
}
run("web", C.green, VITE, DEV ? ["--port", "5173", "--strictPort"] : ["preview", "--port", "5173", "--strictPort"], { cwd: path.join(ROOT, "web") });
await waitFor("web", "http://localhost:5173/");

console.log(`
${C.bold}Ready.${C.reset}
  Story          ${C.cyan}http://localhost:5173/${C.reset}
  Command Center ${C.cyan}http://localhost:5173/command${C.reset}
  Citizen SOS    ${C.cyan}http://localhost:5173/sos${C.reset}
  Django admin   ${C.cyan}http://127.0.0.1:8001/admin${C.reset}  ${C.dim}(admin / relief2018)${C.reset}
  Coordinator    ${C.dim}coordinator@reliefgrid.demo / relief2018 (prefilled)${C.reset}
  Surge drill    ${C.dim}npm run surge   or the Start button on the map${C.reset}

${C.dim}Ctrl+C stops everything.${C.reset}
`);
if (!args.has("--no-open") && process.platform === "darwin") spawn("open", ["http://localhost:5173/"], { stdio: "ignore" });
