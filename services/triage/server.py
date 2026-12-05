"""Flask API for the ReliefGrid triage service."""
import time

from flask import Flask, jsonify, request

from triage.engine import dedupe, sitrep, triage

app = Flask(__name__)
STARTED = time.time()


@app.after_request
def cors(response):
    """Allow the dashboard to call the service directly during development."""
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.get("/health")
def health():
    """Liveness probe."""
    return jsonify(status="ok", service="triage", uptime=round(time.time() - STARTED))


@app.post("/triage")
def triage_route():
    """Score a message."""
    body = request.get_json(silent=True) or {}
    message = (body.get("message") or "").strip()
    if not message:
        return jsonify(error="Invalid text! Please try again."), 400
    return jsonify(triage(message, body.get("people")))


@app.post("/dedupe")
def dedupe_route():
    """Find a likely duplicate among candidate requests."""
    body = request.get_json(silent=True) or {}
    return jsonify(match=dedupe(body.get("request", {}), body.get("candidates", [])))


@app.post("/sitrep")
def sitrep_route():
    """Generate a situation report from aggregate stats."""
    return jsonify(sitrep(request.get_json(silent=True) or {}))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001)
