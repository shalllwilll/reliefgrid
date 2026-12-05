# ReliefGrid

A flood-response command platform, built as the capstone for the IBM Full Stack Software Developer certificate. It is modelled on the 2018 Kerala floods and the volunteer site keralarescue.in.

ReliefGrid turns a flood of free-text rescue requests into a ranked, deduplicated queue that coordinators can act on, and it explains every priority it assigns.

> All requests, people and phone numbers in this project are **synthetic demo data**.

## Run it

You need Node 20 or newer, Python 3.11 or newer, and optionally MongoDB on `:27017`. Without MongoDB, the intake API keeps requests in memory.

```bash
npm run setup     # one time: Python venv, pip + npm installs, Django migrate + seed
npm run demo      # starts every service, builds the web app, opens the browser
```

| What | URL |
|---|---|
| Story (landing) | http://localhost:5173/ |
| Command Center | http://localhost:5173/command |
| Citizen SOS | http://localhost:5173/sos |
| Django admin | http://127.0.0.1:8001/admin (`admin` / `relief2018`) |
| Coordinator login | `coordinator@reliefgrid.demo` / `relief2018` (prefilled) |

Options:
- `npm run demo -- --dev` runs the Vite dev server with hot reload.
- `npm run demo -- --keep-data` keeps the requests already stored in MongoDB.
- `npm run demo -- --no-open` doesn't open a browser.

The web app never depends on the services being up. If `/api/health` fails, or the socket stays disconnected for 7 seconds, it switches to a simulation engine running in the browser and shows a **SIMULATED** badge. Click the badge to reconnect.

## Demo walkthrough (about 6 minutes)

1. **Story (`/`).** The 3D Kerala relief map shows each open request as a pillar, and the water rises with demand. Scroll down for the 2018 facts and the five-step flow.
2. **Citizen SOS (`/sos`).** Type *"trapped on the roof with a baby, water rising"*. The priority gauge and its reasons update as you type. Submit to get a ticket and queue position.
3. **Command Center (`/command`).** The new plea appears in the queue and pulses on the map. Click it: the camera flies there and the drawer shows highlighted words, the score breakdown, duplicates and emotion. **Assign** the nearest team to draw the dispatch arc.
4. **Surge drill.** Pick 500 and press Start (sign in when asked; the drill starts right after). Watch the pulse line spike, the queue re-sort and duplicates merge.
5. **Dispatch (`/dispatch`).** Drag cards across New, Assigned, En route and Rescued, or drop a card on a team. The change appears in the Django admin (`Assignments`).
6. **Triage Lab (`/lab`).** Watch the pipeline score a message step by step. The Flask and browser engines should agree.
7. **Analytics, Situation report, Ops.** Charts with table views; a printable briefing written from live numbers; service health, autoscaling and CI checks.

Keyboard: `⌘K` opens the command palette, `G` then `1`–`6` switches screens, and `J`/`K` moves through the queue.

## Architecture

```
            ┌───────────────────────── web (React, Vite) ──────────────────────────┐
            │ Redux store ← connection layer → live adapter (REST + Socket.IO)     │
            │                                 → sim adapter (browser engine)       │
            └───────────────┬───────────────────────────────┬──────────────────────┘
                            │ /api, /socket.io              │ /triage-api
                 ┌──────────▼──────────┐         ┌──────────▼──────────┐
                 │ intake-api :4000    │────────▶│ triage :5001        │
                 │ Express, Socket.IO, │  score, │ Flask, VADER,       │
                 │ JWT, Mongoose       │  dedupe │ rapidfuzz, pytest   │
                 └──────────┬──────────┘         └─────────────────────┘
                            │ teams, assignments
                 ┌──────────▼──────────┐   ┌──────────────┐
                 │ core :8001          │   │ MongoDB      │
                 │ Django, SQLite,     │   │ :27017       │
                 │ admin               │   └──────────────┘
                 └─────────────────────┘
```

| Folder | Contents |
|---|---|
| `web/` | React 19, Redux Toolkit, React Router, Tailwind v4, three.js through @react-three/fiber and drei, motion, Recharts, cmdk, dnd-kit |
| `services/intake-api/` | Receives pleas, calls triage and dedupe, stores them, and pushes `request:new` / `request:update` / `stats` over Socket.IO |
| `services/triage/` | Rule-based, explainable scoring (lexicon plus VADER tone plus people count), duplicate detection, and sitrep text |
| `services/core/` | Teams, resources and the assignment log, with the Django admin |
| `shared/` | The triage lexicon and the synthetic plea generator, used by the browser, the API and the scripts |
| `ops/` | `docker-compose.yml` and Kubernetes manifests: Deployments, Services, Ingress, and HPAs (min 2, max 10, 60% CPU) |
| `scripts/` | `demo`, `surge` (load generator), `checks` (writes the CI results the Ops page shows), `setup.sh` |

### Triage in one paragraph

The message is lower-cased and matched against the lexicon in `shared/lexicon.json` on whole words. Each rule that fires adds its weight once, and de-escalating rules ("we are safe now") subtract. The number of people adds up to +0.12, and a distressed tone (VADER compound below 0) adds up to +0.12. The total is clamped to the range 0–1: P1 at 0.70 or more, P2 at 0.45, P3 at 0.25, and P4 otherwise. Every point of the score points back to a highlighted phrase.

## Scripts

```bash
npm run surge -- --count 500 --seconds 45   # load test against the running intake API
npm run checks                              # lint + tests + build, results shown on /ops
npm test                                    # pytest for the triage service
```

The last local surge run (300 pleas in 20 s): 300 accepted, 0 failed, 44 merged as duplicates, p50 9 ms and p95 15 ms round trip.

## Docker and Kubernetes

Docker isn't installed on the development laptop yet. The files are ready:

```bash
docker compose -f ops/docker-compose.yml up --build   # web on http://localhost:8080
kubectl apply -f ops/k8s/                             # see ops/k8s/README.md
```

CI (`.github/workflows/ci.yml`) runs pylint, pytest, the Django checks, ESLint and the web build, then builds the four images.

## Data and sources

- The case facts on the landing page (433 deaths, about 1.4 million displaced, keralarescue.in built in about 14 hours by around 1,500 volunteers) come from the Kerala Post Disaster Needs Assessment (2018), the PyCon India 2019 talk on keralarescue.in, and reporting by ThePrint and The News Minute.
- The terrain is stylised, not survey data. Supply levels on the Dispatch board are illustrative. The Ops page labels its pod counts as simulated.
