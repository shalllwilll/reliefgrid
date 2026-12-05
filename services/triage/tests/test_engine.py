"""Unit tests for the triage engine and API."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server import app  # noqa: E402  pylint: disable=wrong-import-position
from triage.engine import dedupe, sitrep, triage  # noqa: E402  pylint: disable=wrong-import-position


def test_critical_roof_infant():
    result = triage("Water at roof level. 2 elderly + infant trapped. Please hurry!")
    assert result["priority"] == "P1"
    ids = {r["id"] for r in result["reasons"]}
    assert {"roof", "infant", "elderly", "trapped"} <= ids


def test_info_request_is_low():
    result = triage("Any update on the status of my relatives in Aluva camp?")
    assert result["priority"] == "P4"


def test_offer_of_help_is_low():
    assert triage("I have a boat and want to volunteer in Kottayam")["priority"] == "P4"


def test_food_only_is_medium():
    result = triage("No food since two days for 6 people at the school")
    assert result["priority"] in {"P2", "P3"}
    assert "food" in result["needs"]


def test_spans_point_at_terms():
    msg = "Pregnant woman needs evacuation"
    result = triage(msg)
    span = result["spans"][0]
    assert msg.lower()[span["start"]:span["end"]] == "pregnant"


def test_emotions_shape():
    result = triage("We are terrified, water rising, help")
    assert set(result["emotions"]) == {"anger", "disgust", "fear", "joy", "sadness"}
    assert result["dominantEmotion"] == "fear"


def test_dedupe_same_phone_nearby():
    a = {"phone": "+91 98470 11223", "lat": 9.318, "lon": 76.611, "message": "Family trapped on roof"}
    b = {"id": "RG-1", "phone": "9847011223", "lat": 9.319, "lon": 76.612,
         "message": "My family is trapped on the roof"}
    match = dedupe(a, [b])
    assert match and match["id"] == "RG-1"


def test_dedupe_unrelated():
    a = {"phone": "111", "lat": 9.3, "lon": 76.6, "message": "Need water"}
    b = {"id": "RG-2", "phone": "222", "lat": 10.5, "lon": 76.2, "message": "Bridge collapsed"}
    assert dedupe(a, [b]) is None


def test_sitrep_recommends_boats():
    report = sitrep({"total": 10, "byPriority": {"P1": 5}, "teamsOut": 2,
                     "hotspots": [{"district": "Chengannur", "open": 4}]})
    assert any("boats" in r for r in report["recommendations"])


def test_api_blank_input_400():
    client = app.test_client()
    response = client.post("/triage", json={"message": "  "})
    assert response.status_code == 400
    assert response.get_json()["error"] == "Invalid text! Please try again."


def test_api_health():
    assert app.test_client().get("/health").get_json()["status"] == "ok"
