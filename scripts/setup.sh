#!/usr/bin/env bash
# One-time setup: Python venv, Node packages, Django database and seed data.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m venv .venv
.venv/bin/pip install -q -r services/triage/requirements.txt -r services/triage/requirements-dev.txt -r services/core/requirements.txt
(cd services/intake-api && npm install --silent)
(cd web && npm install --silent)
(cd services/core && ../../.venv/bin/python manage.py migrate --noinput && ../../.venv/bin/python manage.py seed_core)
echo "Setup complete. Run: npm run demo"
