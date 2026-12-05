"""Explainable triage engine for ReliefGrid.

Scores a free-text distress message from 0 to 1 and maps it to a priority
(P1 critical to P4 low). Every point of score is traced back to a matched
phrase, so coordinators always see *why* a request was ranked.
"""
import json
import math
import os
import re
from functools import lru_cache

from rapidfuzz import fuzz
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

LEXICON_PATH = os.environ.get(
    "RELIEFGRID_LEXICON",
    os.path.join(os.path.dirname(__file__), "..", "..", "..", "shared", "lexicon.json"),
)
EMOTIONS = ("anger", "disgust", "fear", "joy", "sadness")
_VADER = SentimentIntensityAnalyzer()
_PEOPLE = re.compile(
    r"(?:family of|we are|there are|total|around|about)?\s*(\d{1,3})\s*"
    r"(?:people|persons|members|of us|adults|families|kids|children|elderly)",
    re.IGNORECASE,
)


@lru_cache(maxsize=1)
def lexicon():
    """Load the shared lexicon (the same file the JavaScript engine reads)."""
    with open(LEXICON_PATH, encoding="utf-8") as handle:
        return json.load(handle)


def _find_terms(text, terms):
    """Return (start, end, term) for every whole-phrase match of any term."""
    found = []
    for term in terms:
        pattern = r"(?<![a-z])" + re.escape(term) + r"(?![a-z])"
        for match in re.finditer(pattern, text):
            found.append((match.start(), match.end(), term))
    return found


def _people_count(text):
    counts = [int(m.group(1)) for m in _PEOPLE.finditer(text)]
    return max(counts) if counts else None


def _priority(score, thresholds):
    for level in ("P1", "P2", "P3"):
        if score >= thresholds[level]:
            return level
    return "P4"


def _emotions(text):
    lex = lexicon()["emotions"]
    raw = {e: len(_find_terms(text, lex.get(e, []))) for e in EMOTIONS}
    total = sum(raw.values())
    if total == 0:
        scores = {e: 0.0 for e in EMOTIONS}
        return scores, None
    scores = {e: round(raw[e] / total, 3) for e in EMOTIONS}
    return scores, max(scores, key=scores.get)


def _match_rules(text, rules):
    """Apply every lexicon rule; return (reasons, spans, matched rule ids)."""
    reasons, spans, hit_ids = [], [], set()
    for rule in rules:
        matches = _find_terms(text, rule["terms"])
        if not matches:
            continue
        hit_ids.add(rule["id"])
        reasons.append({
            "id": rule["id"], "label": rule["label"], "category": rule["category"],
            "weight": rule["weight"], "terms": sorted({m[2] for m in matches}),
        })
        spans.extend({"start": s, "end": e, "term": t, "category": rule["category"]}
                     for s, e, t in matches)
    return reasons, spans, hit_ids


def triage(message, people=None):
    """Score one message. Returns a JSON-serialisable dict."""
    text = (message or "").lower()
    lex = lexicon()
    reasons, spans, hit_ids = _match_rules(text, lex["rules"])
    score = sum(r["weight"] for r in reasons)

    count = people if people else _people_count(text)
    if count and count > 1:
        bonus = round(min(0.12, 0.015 * count), 3)
        score += bonus
        reasons.append({"id": "people", "label": f"{count} people affected",
                        "category": "scale", "weight": bonus, "terms": []})

    compound = _VADER.polarity_scores(message or "")["compound"]
    if compound < 0:
        distress = round(-compound * 0.12, 3)
        score += distress
        reasons.append({"id": "sentiment", "label": "Distressed tone (VADER)",
                        "category": "tone", "weight": distress, "terms": []})

    score = round(max(0.0, min(1.0, score)), 3)
    emotions, dominant = _emotions(text)
    needs = [need for need, ids in lex["needs"].items() if hit_ids.intersection(ids)]
    reasons.sort(key=lambda r: -abs(r["weight"]))
    spans.sort(key=lambda s: s["start"])
    return {
        "priority": _priority(score, lex["thresholds"]),
        "score": score,
        "reasons": reasons,
        "spans": spans,
        "sentiment": round(compound, 3),
        "emotions": emotions,
        "dominantEmotion": dominant,
        "needs": needs or ["general"],
        "people": count,
        "engine": "flask",
    }


def _digits(phone):
    return re.sub(r"\D", "", phone or "")[-10:]


def haversine_m(lat1, lon1, lat2, lon2):
    """Distance in metres between two coordinates."""
    rad = math.radians
    dlat, dlon = rad(lat2 - lat1), rad(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2
         + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.sin(dlon / 2) ** 2)
    return 6371000 * 2 * math.asin(math.sqrt(a))


def dedupe(request, candidates):
    """Find the best duplicate of `request` among `candidates`, or None."""
    best = None
    for cand in candidates:
        signals, score = [], 0.0
        phone_a, phone_b = _digits(request.get("phone")), _digits(cand.get("phone"))
        if phone_a and phone_a == phone_b:
            score += 0.55
            signals.append("same phone")
        if None not in (request.get("lat"), request.get("lon"), cand.get("lat"), cand.get("lon")):
            dist = haversine_m(request["lat"], request["lon"], cand["lat"], cand["lon"])
            if dist < 300:
                score += 0.25 * (1 - dist / 300)
                signals.append(f"{int(dist)} m apart")
        text = fuzz.token_set_ratio(request.get("message", ""), cand.get("message", "")) / 100
        if text > 0.6:
            score += 0.35 * text
            signals.append(f"{int(text * 100)}% similar text")
        score = round(min(1.0, score), 3)
        if score >= 0.6 and (best is None or score > best["score"]):
            best = {"id": cand.get("id"), "score": score, "signals": signals}
    return best


def sitrep(stats):
    """Turn aggregate stats into a short, plain-language situation report."""
    total = stats.get("total", 0)
    by_p = stats.get("byPriority", {})
    hot = stats.get("hotspots", [])[:3]
    teams = stats.get("teamsOut", 0)
    rescued = stats.get("rescued", 0)
    merged = stats.get("merged", 0)
    lines = [
        f"{total} requests received; {by_p.get('P1', 0)} critical (P1) and "
        f"{by_p.get('P2', 0)} high (P2).",
        f"{rescued} requests marked rescued; {teams} teams currently deployed.",
        f"{merged} duplicate reports merged, saving coordinator time.",
    ]
    if hot:
        names = ", ".join(f"{h['district']} ({h['open']} open)" for h in hot)
        lines.append(f"Hotspots: {names}.")
    recs = []
    open_p1 = stats.get("openByPriority", by_p).get("P1", 0)
    if open_p1 > teams:
        recs.append(f"{open_p1} critical requests are open with {teams} teams out: "
                    "request additional boats.")
    if hot:
        recs.append(f"Prioritise {hot[0]['district']}: highest open critical load.")
    recs.append("Keep duplicate merging on to protect team capacity.")
    return {"summary": lines, "recommendations": recs}
