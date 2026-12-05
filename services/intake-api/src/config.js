// Render passes service hosts without a scheme; local runs pass full URLs.
const url = (v, fallback) => (!v ? fallback : /^https?:\/\//.test(v) ? v : `https://${v}`);

export const PORT = Number(process.env.PORT || 4000);
export const TRIAGE_URL = url(process.env.TRIAGE_URL, "http://127.0.0.1:5001");
export const CORE_URL = url(process.env.CORE_URL, "http://127.0.0.1:8001");
export const MONGO_URL = process.env.MONGO_URL || "mongodb://127.0.0.1:27017/reliefgrid";
export const JWT_SECRET = process.env.JWT_SECRET || "reliefgrid-demo-secret-change-me";
export const DEMO_USER = {
  email: process.env.DEMO_EMAIL || "coordinator@reliefgrid.demo",
  password: process.env.DEMO_PASSWORD || "relief2018",
  name: "District Coordinator",
  role: "coordinator",
};
// The surge/field simulation is a demo feature; it is clearly labelled in the UI.
export const AMBIENT = process.env.AMBIENT !== "off";
