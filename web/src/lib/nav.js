import { Radar, SquareKanban, ChartLine, FlaskConical, FileText, Server } from "lucide-react";

export const NAV = [
  { to: "/command", label: "Command Center", icon: Radar, desc: "Live map and triage queue", key: "1" },
  { to: "/dispatch", label: "Dispatch", icon: SquareKanban, desc: "Assign rescue teams", key: "2" },
  { to: "/analytics", label: "Analytics", icon: ChartLine, desc: "Trends, hotspots, response times", key: "3" },
  { to: "/lab", label: "Triage Lab", icon: FlaskConical, desc: "See how a plea is scored", key: "4" },
  { to: "/sitrep", label: "Situation report", icon: FileText, desc: "Generated briefing", key: "5" },
  { to: "/ops", label: "Ops", icon: Server, desc: "Services, scaling, CI", key: "6" },
];
