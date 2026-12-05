// Synthetic distress-message generator for demos and surge tests.
// Every message, name and phone number here is invented.
import { PLACES } from "./places.js";

const FIRST = ["Anil", "Bindu", "Joseph", "Fathima", "Suresh", "Mary", "Rajesh", "Lakshmi", "Thomas", "Aisha", "Vinod", "Sreeja", "Babu", "Leela", "Shibu", "Nisha", "George", "Remya", "Ajith", "Shalini"];
const LAST = ["K", "P", "Varghese", "Nair", "Menon", "Joseph", "Kurian", "Pillai", "Abraham", "Rahman", "Das", "Mathew"];

const CRITICAL = [
  "Water at roof level. {n} people including {v} trapped on the terrace. Please hurry!",
  "We are stranded on the second floor, water rising fast. {v} with us. Phone battery low.",
  "Family of {n} trapped, water is chest deep inside the house. {v} cannot walk. Help us!",
  "House near the river collapsed partly. {v} injured and bleeding. Need rescue immediately.",
  "Strong current, my neighbours are being swept away near the bridge. {n} people. SOS!",
  "Pregnant woman in labour pain on rooftop with {n} others. Boat needed urgently.",
  "Grandmother is bedridden and on oxygen, power gone, water entering the first floor.",
  "Landslide behind our house, cracks in the walls. {n} people including {v}. Please help.",
];
const HIGH = [
  "{n} people stuck in the church upstairs, water rising slowly. {v} among us.",
  "Elderly couple alone on first floor, no food since two days. Neighbours left.",
  "Diabetic patient needs insulin, medicine finished. We are {n} people cut off by water.",
  "Child with high fever, roads cut off. {n} of us waiting on the terrace.",
  "Water level rising near the school, {n} families stranded with {v}.",
];
const MEDIUM = [
  "No drinking water for {n} people at the community hall. Food running low.",
  "We are {n} people on higher ground, safe for now but no food since morning.",
  "Need medicines and drinking water for {n} people at the temple. No injuries.",
  "Power line down on our street, water knee deep. {n} people at home.",
];
const LOW = [
  "Any update on the status of my relatives near {p}? Cannot reach their phone.",
  "We are safe now and reached camp at {p}. Please remove our earlier request.",
  "I have a boat and want to volunteer for rescue near {p}.",
  "Where is the camp for {p} area? How to reach there?",
  "Can donate food packets and clothes for {p} relief camp.",
];
const VULN = ["an infant", "2 elderly people", "a pregnant woman", "a disabled person", "3 children", "my bedridden father", "a 6 months old baby", "an elderly woman"];

const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
const jitter = (v, amt) => v + (Math.random() - 0.5) * amt;

function weightedPlace() {
  const total = PLACES.reduce((a, p) => a + p.risk, 0);
  let x = Math.random() * total;
  for (const p of PLACES) { x -= p.risk; if (x <= 0) return p; }
  return PLACES[0];
}

let seq = 0;
export function phone() {
  return `+91 9${Math.floor(1000 + Math.random() * 8999)} ${Math.floor(10000 + Math.random() * 89999)}`;
}

export function generatePlea({ tier } = {}) {
  const place = weightedPlace();
  const r = Math.random();
  const t = tier || (r < 0.22 ? "critical" : r < 0.5 ? "high" : r < 0.8 ? "medium" : "low");
  const tpl = pick({ critical: CRITICAL, high: HIGH, medium: MEDIUM, low: LOW }[t]);
  const n = 2 + Math.floor(Math.random() * 9);
  const message = tpl.replace("{n}", n).replace("{v}", pick(VULN)).replace("{p}", place.name);
  seq += 1;
  return {
    name: `${pick(FIRST)} ${pick(LAST)}`,
    phone: phone(),
    message,
    people: n,
    place: place.name,
    district: place.district,
    lat: jitter(place.lat, 0.05),
    lon: jitter(place.lon, 0.05),
    source: pick(["web", "web", "sms", "helpline", "whatsapp"]),
    synthetic: true,
  };
}

// A re-report of an earlier request: same phone, nearby, reworded.
export function duplicateOf(orig) {
  const prefixes = ["Repeating: ", "Still waiting! ", "Second message: ", "Please see earlier msg. ", ""];
  return {
    ...orig,
    name: Math.random() < 0.5 ? orig.name : `${pick(FIRST)} (relative)`,
    message: pick(prefixes) + orig.message,
    lat: orig.lat + (Math.random() - 0.5) * 0.002,
    lon: orig.lon + (Math.random() - 0.5) * 0.002,
    source: pick(["sms", "helpline", "whatsapp"]),
  };
}

export const TEAMS = [
  { id: "T-01", name: "Boat Alpha", kind: "boat", base: "Chengannur", lat: 9.31, lon: 76.6, capacity: 12 },
  { id: "T-02", name: "Boat Bravo", kind: "boat", base: "Kuttanad", lat: 9.39, lon: 76.46, capacity: 12 },
  { id: "T-03", name: "Boat Charlie", kind: "boat", base: "Aluva", lat: 10.11, lon: 76.35, capacity: 10 },
  { id: "T-04", name: "Boat Delta", kind: "boat", base: "Ranni", lat: 9.38, lon: 76.78, capacity: 8 },
  { id: "T-05", name: "Fishermen Unit 1", kind: "boat", base: "Paravur", lat: 10.14, lon: 76.23, capacity: 15 },
  { id: "T-06", name: "Fishermen Unit 2", kind: "boat", base: "Chalakudy", lat: 10.3, lon: 76.33, capacity: 15 },
  { id: "T-07", name: "Medic One", kind: "medical", base: "Thiruvalla", lat: 9.38, lon: 76.57, capacity: 4 },
  { id: "T-08", name: "Medic Two", kind: "medical", base: "Kottayam town", lat: 9.59, lon: 76.52, capacity: 4 },
  { id: "T-09", name: "Navy Helo 21", kind: "air", base: "Kochi", lat: 9.94, lon: 76.27, capacity: 6 },
  { id: "T-10", name: "Ground Crew A", kind: "ground", base: "Aranmula", lat: 9.33, lon: 76.69, capacity: 10 },
  { id: "T-11", name: "Ground Crew B", kind: "ground", base: "Kalady", lat: 10.17, lon: 76.44, capacity: 10 },
  { id: "T-12", name: "Supply Run", kind: "supply", base: "Thrissur town", lat: 10.53, lon: 76.21, capacity: 20 },
];

export const RESOURCES = [
  { id: "R-1", name: "Rescue boats", category: "transport", unit: "boats", total: 48, available: 17 },
  { id: "R-2", name: "Life jackets", category: "safety", unit: "units", total: 900, available: 412 },
  { id: "R-3", name: "Food packets", category: "food", unit: "packets", total: 12000, available: 5240 },
  { id: "R-4", name: "Drinking water", category: "water", unit: "litres", total: 40000, available: 13800 },
  { id: "R-5", name: "Medical kits", category: "medical", unit: "kits", total: 600, available: 133 },
  { id: "R-6", name: "Camp capacity", category: "shelter", unit: "beds", total: 25000, available: 6900 },
];
