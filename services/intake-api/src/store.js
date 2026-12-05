// In-memory working set with write-through persistence to MongoDB.
// If MongoDB is unreachable the service keeps running from memory.
import mongoose from "mongoose";
import { MONGO_URL } from "./config.js";

// Requests are stored through the native driver: a Mongoose model would treat
// `id` as its virtual getter and drop the ticket ID from every saved document.
const requests = () => mongoose.connection.db.collection("requests");

export const state = {
  requests: new Map(), // id -> request
  teams: new Map(), // id -> team
  resources: [],
  feed: [], // recent activity items
  seq: 1000,
  mongo: false,
};

export async function connectMongo() {
  try {
    await mongoose.connect(MONGO_URL, { serverSelectionTimeoutMS: 1500 });
    state.mongo = true;
    console.log("[intake] MongoDB connected");
  } catch {
    state.mongo = false;
    console.warn("[intake] MongoDB unavailable, running in memory");
  }
}

export async function loadFromMongo() {
  if (!state.mongo) return 0;
  const docs = (await requests().find({}, { projection: { _id: 0 } }).toArray()).filter((d) => d.id);
  for (const d of docs) state.requests.set(d.id, d);
  for (const d of docs) state.seq = Math.max(state.seq, Number(String(d.id).replace(/\D/g, "")) || 0);
  return docs.length;
}

export async function resetMongo() {
  if (state.mongo) await requests().deleteMany({});
}

const pending = new Map();
let flushTimer = null;
export function persist(req) {
  if (!state.mongo) return;
  pending.set(req.id, req);
  if (!flushTimer) flushTimer = setTimeout(flush, 400);
}
async function flush() {
  flushTimer = null;
  const batch = [...pending.values()];
  pending.clear();
  if (!batch.length) return;
  try {
    await requests().bulkWrite(batch.map((r) => ({ replaceOne: { filter: { id: r.id }, replacement: r, upsert: true } })));
  } catch (err) {
    console.warn("[intake] persist failed:", err.message);
  }
}

export function nextId() {
  state.seq += 1;
  return `RG-${state.seq}`;
}

export function pushFeed(item) {
  const entry = { at: Date.now(), ...item };
  state.feed.unshift(entry);
  state.feed.length = Math.min(state.feed.length, 80);
  return entry;
}
