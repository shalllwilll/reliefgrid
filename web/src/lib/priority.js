import { Siren, TriangleAlert, CircleDot, Info } from "lucide-react";

export const PRIORITY = {
  P1: { label: "Critical", color: "#FF3B3B", tw: "text-p1", bg: "bg-p1", icon: Siren, rank: 1 },
  P2: { label: "High", color: "#FF9F43", tw: "text-p2", bg: "bg-p2", icon: TriangleAlert, rank: 2 },
  P3: { label: "Medium", color: "#7FA8FF", tw: "text-p3", bg: "bg-p3", icon: CircleDot, rank: 3 },
  P4: { label: "Low", color: "#6E7480", tw: "text-p4", bg: "bg-p4", icon: Info, rank: 4 },
};
export const PRIORITIES = ["P1", "P2", "P3", "P4"];

export const STATUS = {
  new: { label: "Awaiting dispatch", short: "New", color: "#EDEDED" },
  assigned: { label: "Team assigned", short: "Assigned", color: "#7FA8FF" },
  enroute: { label: "Team en route", short: "En route", color: "#3D7BFF" },
  rescued: { label: "Rescued", short: "Rescued", color: "#3BD671" },
  merged: { label: "Merged duplicate", short: "Merged", color: "#6B727D" },
};

export const CATEGORY_COLOR = {
  threat: "#FF3B3B",
  vulnerable: "#FF9F43",
  medical: "#FF7AA8",
  needs: "#7FA8FF",
  tone: "#C9A7FF",
  scale: "#3BD671",
  deescalate: "#8A8F98",
};

export const TEAM_KIND = {
  boat: "Boat", medical: "Medical", air: "Air", ground: "Ground", supply: "Supply",
};

export function sortQueue(a, b) {
  const pa = PRIORITY[a.triage.priority].rank, pb = PRIORITY[b.triage.priority].rank;
  if (pa !== pb) return pa - pb;
  if (a.triage.score !== b.triage.score) return b.triage.score - a.triage.score;
  return a.createdAt - b.createdAt;
}
