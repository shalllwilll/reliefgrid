export function timeAgo(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
}

export function clock(ts) {
  return new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export const fmt = (n) => (n == null ? "–" : Number(n).toLocaleString("en-IN"));

export function maskPhone(p) {
  if (!p) return "No phone";
  const d = p.replace(/\D/g, "");
  return `+91 ${d.slice(-10, -8)}xxx xx${d.slice(-3)}`;
}

export function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}
