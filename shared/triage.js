// JavaScript port of the Flask triage engine (services/triage/triage/engine.py).
// Reads the same shared lexicon, so both engines rank requests identically,
// except that tone uses a small built-in word list instead of full VADER.
import LEXICON from "./lexicon.json" with { type: "json" };

export const EMOTIONS = ["anger", "disgust", "fear", "joy", "sadness"];
export { LEXICON };

const NEG_TONE = {
  help: 0.4, trapped: 0.5, scared: 0.6, terrified: 0.8, afraid: 0.5, panic: 0.6, dying: 0.8,
  drowning: 0.8, injured: 0.5, bleeding: 0.6, dead: 0.8, died: 0.8, lost: 0.4, crying: 0.5,
  hungry: 0.4, starving: 0.6, urgent: 0.3, emergency: 0.4, please: 0.1, nobody: 0.3, desperate: 0.7,
};
const POS_TONE = { safe: 0.5, thanks: 0.5, thank: 0.5, rescued: 0.4, fine: 0.3, okay: 0.2 };

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const termCache = new Map();
function termRegex(term) {
  if (!termCache.has(term)) termCache.set(term, new RegExp(`(?<![a-z])${escapeRe(term)}(?![a-z])`, "g"));
  return termCache.get(term);
}

function findTerms(text, terms) {
  const found = [];
  for (const term of terms) {
    const re = termRegex(term);
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) found.push([m.index, m.index + term.length, term]);
  }
  return found;
}

export function toneScore(message) {
  const words = (message || "").toLowerCase().match(/[a-z']+/g) || [];
  let neg = 0, pos = 0;
  for (const w of words) { neg += NEG_TONE[w] || 0; pos += POS_TONE[w] || 0; }
  const raw = pos - neg;
  return Math.max(-1, Math.min(1, raw / Math.sqrt(raw * raw + 4))); // VADER-style normalisation
}

function peopleCount(text) {
  const re = /(?:family of|we are|there are|total|around|about)?\s*(\d{1,3})\s*(?:people|persons|members|of us|adults|families|kids|children|elderly)/gi;
  let m, max = null;
  while ((m = re.exec(text))) max = Math.max(max ?? 0, Number(m[1]));
  return max;
}

function priorityOf(score, t) {
  if (score >= t.P1) return "P1";
  if (score >= t.P2) return "P2";
  if (score >= t.P3) return "P3";
  return "P4";
}

export function triage(message, people = null) {
  const text = (message || "").toLowerCase();
  const reasons = [], spans = [], hit = new Set();
  let score = 0;
  for (const rule of LEXICON.rules) {
    const matches = findTerms(text, rule.terms);
    if (!matches.length) continue;
    hit.add(rule.id);
    score += rule.weight;
    reasons.push({ id: rule.id, label: rule.label, category: rule.category, weight: rule.weight, terms: [...new Set(matches.map((m) => m[2]))].sort() });
    for (const [start, end, term] of matches) spans.push({ start, end, term, category: rule.category });
  }
  const count = people || peopleCount(text);
  if (count && count > 1) {
    const bonus = Math.round(Math.min(0.12, 0.015 * count) * 1000) / 1000;
    score += bonus;
    reasons.push({ id: "people", label: `${count} people affected`, category: "scale", weight: bonus, terms: [] });
  }
  const compound = toneScore(message);
  if (compound < 0) {
    const distress = Math.round(-compound * 0.12 * 1000) / 1000;
    score += distress;
    reasons.push({ id: "sentiment", label: "Distressed tone", category: "tone", weight: distress, terms: [] });
  }
  score = Math.round(Math.max(0, Math.min(1, score)) * 1000) / 1000;

  const raw = Object.fromEntries(EMOTIONS.map((e) => [e, findTerms(text, LEXICON.emotions[e] || []).length]));
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  const emotions = Object.fromEntries(EMOTIONS.map((e) => [e, total ? Math.round((raw[e] / total) * 1000) / 1000 : 0]));
  const dominantEmotion = total ? EMOTIONS.reduce((a, b) => (emotions[b] > emotions[a] ? b : a)) : null;
  const needs = Object.entries(LEXICON.needs).filter(([, ids]) => ids.some((id) => hit.has(id))).map(([n]) => n);

  reasons.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
  spans.sort((a, b) => a.start - b.start);
  return {
    priority: priorityOf(score, LEXICON.thresholds), score, reasons, spans,
    sentiment: Math.round(compound * 1000) / 1000, emotions, dominantEmotion,
    needs: needs.length ? needs : ["general"], people: count, engine: "browser",
  };
}

const digits = (p) => (p || "").replace(/\D/g, "").slice(-10);
export function haversineM(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
}

function tokenSet(a, b) {
  const A = new Set((a || "").toLowerCase().match(/[a-z0-9]+/g) || []);
  const B = new Set((b || "").toLowerCase().match(/[a-z0-9]+/g) || []);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

export function dedupe(request, candidates) {
  let best = null;
  for (const c of candidates) {
    const signals = [];
    let score = 0;
    const pa = digits(request.phone), pb = digits(c.phone);
    if (pa && pa === pb) { score += 0.55; signals.push("same phone"); }
    if (request.lat != null && c.lat != null) {
      const d = haversineM(request.lat, request.lon, c.lat, c.lon);
      if (d < 300) { score += 0.25 * (1 - d / 300); signals.push(`${Math.round(d)} m apart`); }
    }
    const t = tokenSet(request.message, c.message);
    if (t > 0.6) { score += 0.35 * t; signals.push(`${Math.round(t * 100)}% similar text`); }
    score = Math.round(Math.min(1, score) * 1000) / 1000;
    if (score >= 0.6 && (!best || score > best.score)) best = { id: c.id, score, signals };
  }
  return best;
}
