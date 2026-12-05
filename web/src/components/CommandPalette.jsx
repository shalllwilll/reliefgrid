import { useMemo, useState } from "react";
import { Command } from "cmdk";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Zap, FileText, RotateCcw, LogIn, LogOut, Smartphone, Search, House } from "lucide-react";
import { toast } from "sonner";
import { actions, selectPrimary } from "../store/index.js";
import { guarded } from "../data/connection.js";
import { NAV } from "../lib/nav.js";
import { PriorityBadge } from "./ui.jsx";

function Item({ icon: Icon, children, hint, onSelect, value }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm text-muted data-[selected=true]:bg-ink-700 data-[selected=true]:text-fg"
    >
      {Icon ? <Icon className="size-4 shrink-0 text-faint" aria-hidden /> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint ? <span className="text-xs text-faint">{hint}</span> : null}
    </Command.Item>
  );
}

export function startSurge(count = 500, seconds = 45) {
  return guarded((a) => a.surge(count, seconds))
    .then(() => toast(`Surge drill started: ${count} synthetic pleas over ${seconds} s.`))
    .catch((e) => { if (!e.cancelled) toast.error(e.message); });
}

export default function CommandPalette() {
  const open = useSelector((s) => s.session.paletteOpen);
  const user = useSelector((s) => s.session.user);
  const d = useDispatch();
  const store = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  const close = () => { d(actions.session.paletteOpen(false)); setQ(""); };
  const run = (fn) => () => { close(); fn(); };

  const matches = useMemo(() => {
    if (!open || q.trim().length < 2) return [];
    const needle = q.trim().toLowerCase();
    return selectPrimary(store.getState())
      .filter((r) => `${r.id} ${r.place} ${r.district} ${r.message}`.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [q, open, store]);

  const openRequest = (r) => {
    d(actions.ui.select(r.id));
    d(actions.ui.flyTo({ lat: r.lat, lon: r.lon, id: r.id }));
    navigate("/command");
  };

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(v) => (v ? d(actions.session.paletteOpen(true)) : close())}
      label="Command palette"
      overlayClassName="fixed inset-0 z-50 bg-black/55"
      contentClassName="fixed left-1/2 top-[14vh] z-50 w-[min(640px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-2xl border border-line-strong bg-ink-800 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)]"
      shouldFilter
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-4 text-faint" aria-hidden />
        <Command.Input value={q} onValueChange={setQ} placeholder="Jump to a screen, run a drill, or find a request by ID or place" className="h-13 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-faint" />
      </div>
      <Command.List className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-8 text-center text-sm text-muted">Nothing matches “{q}”. Try a request ID like RG-1042 or a place like Aluva.</Command.Empty>
        {matches.length ? (
          <Command.Group heading="Requests" className="mb-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-faint">
            {matches.map((r) => (
              <Command.Item key={r.id} value={`${r.id} ${r.place} ${r.district} ${q}`} onSelect={run(() => openRequest(r))} className="flex h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm text-muted data-[selected=true]:bg-ink-700 data-[selected=true]:text-fg">
                <PriorityBadge p={r.triage.priority} size="sm" />
                <span className="num text-xs text-fg">{r.id}</span>
                <span className="min-w-0 flex-1 truncate">{r.message}</span>
                <span className="text-xs text-faint">{r.place}</span>
              </Command.Item>
            ))}
          </Command.Group>
        ) : null}
        <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-faint">
          {NAV.map((n) => <Item key={n.to} icon={n.icon} hint={`G ${n.key}`} value={`${n.label} ${n.desc}`} onSelect={run(() => navigate(n.to))}>{n.label} <span className="text-faint">· {n.desc}</span></Item>)}
          <Item icon={House} value="Landing story home" onSelect={run(() => navigate("/"))}>Story and landing page</Item>
          <Item icon={Smartphone} value="Citizen SOS form" onSelect={run(() => window.open("/sos", "_blank"))} hint="new tab">Citizen SOS form</Item>
        </Command.Group>
        <Command.Group heading="Actions" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-faint">
          <Item icon={Zap} value="Run surge drill 500" onSelect={run(() => startSurge(500, 45))}>Run surge drill · 500 pleas</Item>
          <Item icon={Zap} value="Run surge drill 100" onSelect={run(() => startSurge(100, 20))}>Run surge drill · 100 pleas</Item>
          <Item icon={FileText} value="Generate situation report sitrep" onSelect={run(() => navigate("/sitrep?generate=1"))}>Generate situation report</Item>
          <Item icon={RotateCcw} value="Reset demo data reseed" onSelect={run(() => guarded((a) => a.reset()).then(() => toast.success("Demo data reset and reseeded.")).catch((e) => !e.cancelled && toast.error(e.message)))}>Reset demo data</Item>
          {user
            ? <Item icon={LogOut} value="Sign out" onSelect={run(() => d(actions.session.signOut()))}>Sign out</Item>
            : <Item icon={LogIn} value="Sign in coordinator" onSelect={run(() => d(actions.session.loginOpen(true)))}>Sign in as coordinator</Item>}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
