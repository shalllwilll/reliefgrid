import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Smartphone, Search, LogIn, LogOut, RotateCcw } from "lucide-react";
import { NAV } from "../lib/nav.js";
import { toast } from "sonner";
import { actions } from "../store/index.js";
import { retryLive } from "../data/connection.js";
import PulseLine from "./PulseLine.jsx";
import { Kbd, Logo, useNow } from "./ui.jsx";
import Login from "./Login.jsx";
import CommandPalette from "./CommandPalette.jsx";
import { cx, clock } from "../lib/format.js";



const TITLES = Object.fromEntries(NAV.map((n) => [n.to, n]));

function ModeBadge() {
  const mode = useSelector((s) => s.session.mode);
  const reconnecting = useSelector((s) => s.session.reconnecting);
  const [busy, setBusy] = useState(false);
  if (mode === "connecting") return <span className="h-7 w-24 skeleton" aria-label="Connecting" />;
  if (mode === "live") {
    return (
      <span className="inline-flex h-7 items-center gap-2 rounded-full border border-line px-2.5 text-xs font-medium text-fg" title="Connected to the intake, triage and core services">
        <span className={cx("relative size-2 rounded-full", reconnecting ? "bg-amber text-amber" : "bg-ok text-ok rg-ping")} />
        {reconnecting ? "Reconnecting" : "Live"}
      </span>
    );
  }
  return (
    <button
      onClick={async () => {
        setBusy(true);
        const ok = await retryLive();
        setBusy(false);
        if (ok) toast.success("Connected to the live services."); else toast.error("Services are still unreachable. Staying on the demo engine.");
      }}
      className="group inline-flex h-7 items-center gap-2 rounded-full bg-amber/12 px-2.5 text-xs font-semibold text-amber transition-colors hover:bg-amber/20"
      title="All data is synthetic and generated in the browser. Click to retry the live services."
    >
      <span className="size-2 rounded-full bg-amber" />
      Simulated
      <RotateCcw className={cx("size-3 opacity-60 group-hover:opacity-100", busy && "animate-spin")} aria-hidden />
    </button>
  );
}

function Services() {
  const s = useSelector((st) => st.session.services);
  const mode = useSelector((st) => st.session.mode);
  const rows = [["Intake API", s.intake, "Express"], ["Triage", s.triage, "Flask"], ["Core", s.core, "Django"], ["Database", s.mongo, "MongoDB"]];
  return (
    <div className="space-y-1.5 px-3">
      {rows.map(([name, ok, tech]) => (
        <div key={name} className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-muted">
            <span className={cx("size-1.5 rounded-full", mode === "sim" ? "bg-faint" : ok ? "bg-ok" : "bg-alert")} aria-hidden />
            {name}
          </span>
          <span className="text-faint">{mode === "sim" ? "offline" : tech}</span>
        </div>
      ))}
    </div>
  );
}

function Sidebar() {
  const user = useSelector((s) => s.session.user);
  const d = useDispatch();
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-line bg-ink-950 md:flex">
      <Link to="/" className="flex h-14 items-center gap-2.5 px-4" aria-label="ReliefGrid home">
        <Logo className="size-7" />
        <span className="font-condensed text-[19px] font-bold tracking-[-0.01em]">ReliefGrid</span>
      </Link>
      <nav className="mt-2 flex flex-col gap-0.5 px-2" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, key }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => cx(
              "group flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-[13.5px] font-medium transition-colors",
              isActive ? "bg-ink-750 text-fg" : "text-muted hover:bg-ink-800 hover:text-fg",
            )}
          >
            {({ isActive }) => (
              <>
                <Icon className={cx("size-4", isActive ? "text-signal-soft" : "text-faint group-hover:text-muted")} aria-hidden />
                <span className="flex-1">{label}</span>
                <span className="num text-[10px] text-faint opacity-0 transition-opacity group-hover:opacity-100">G{key}</span>
              </>
            )}
          </NavLink>
        ))}
        <div className="my-3 h-px bg-line" />
        <a href="/sos" target="_blank" rel="noreferrer" className="group flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-[13.5px] font-medium text-muted transition-colors hover:bg-ink-800 hover:text-fg">
          <Smartphone className="size-4 text-faint group-hover:text-alert" aria-hidden />
          <span className="flex-1">Citizen SOS</span>
          <span className="text-[11px] text-faint">opens tab</span>
        </a>
      </nav>
      <div className="mt-auto space-y-4 pb-4">
        <div>
          <p className="mb-2 px-3 text-[11px] font-medium text-faint">Services</p>
          <Services />
        </div>
        <div className="mx-2 rounded-xl border border-line bg-ink-900 p-2.5">
          {user ? (
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-signal/15 text-xs font-semibold text-signal-soft">DC</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{user.name}</p>
                <p className="truncate text-[11px] text-faint">Coordinator</p>
              </div>
              <button onClick={() => { d(actions.session.signOut()); toast("Signed out."); }} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-ink-750 hover:text-fg" aria-label="Sign out">
                <LogOut className="size-4" />
              </button>
            </div>
          ) : (
            <button onClick={() => d(actions.session.loginOpen(true))} className="flex w-full items-center gap-2.5 rounded-lg p-1 text-left text-[13px] font-medium text-muted hover:text-fg">
              <LogIn className="size-4" aria-hidden /> Sign in as coordinator
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

function Topbar() {
  const { pathname } = useLocation();
  const meta = TITLES[pathname] || NAV[0];
  const d = useDispatch();
  const ops = useSelector((s) => s.live.ops);
  const now = useNow(10000);
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-line bg-ink-900/90 px-4 backdrop-blur-md md:px-5">
      <div className="min-w-0 shrink-0">
        <h1 className="font-condensed text-[21px] font-bold leading-none tracking-[-0.01em]">{meta.label}</h1>
      </div>
      <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex" title="Each spike is one incoming plea. Red spikes are critical.">
        <div className="min-w-0 flex-1"><PulseLine height={34} /></div>
        <div className="num w-[76px] shrink-0 text-right text-[11px] leading-tight text-muted">
          <span className="text-[15px] font-semibold text-fg">{ops ? ops.rps.toFixed(1) : "–"}</span> /s
          <br />intake
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2.5 lg:ml-0">
        <ModeBadge />
        <span className="num hidden text-xs text-muted xl:inline" title="Local time">{clock(now)} IST</span>
        <button onClick={() => d(actions.session.paletteOpen(true))} className="flex h-8 items-center gap-2 rounded-[10px] border border-line bg-ink-850 pl-2.5 pr-1.5 text-[13px] text-muted transition-colors hover:border-line-strong hover:text-fg">
          <Search className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">Search or jump</span>
          <Kbd>⌘K</Kbd>
        </button>
      </div>
    </header>
  );
}

function MobileNav() {
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-40 flex h-14 items-stretch justify-around border-t border-line bg-ink-950/95 backdrop-blur md:hidden" aria-label="Main">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} aria-label={label} className={({ isActive }) => cx("grid flex-1 place-items-center", isActive ? "text-signal-soft" : "text-faint")}>
          <Icon className="size-5" />
        </NavLink>
      ))}
    </nav>
  );
}

export default function Shell() {
  const d = useDispatch();
  const navigate = useNavigate();
  // Keyboard: ⌘K palette, G then 1–6 to jump between screens.
  useEffect(() => {
    let g = 0;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); d(actions.session.paletteOpen(true)); return; }
      if (e.target.closest("input, textarea, [contenteditable]")) return;
      if (e.key.toLowerCase() === "g") { g = Date.now(); return; }
      if (Date.now() - g < 900) {
        const n = NAV.find((x) => x.key === e.key);
        if (n) navigate(n.to);
        g = 0;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [d, navigate]);

  return (
    <div className="flex min-h-dvh bg-ink-900">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="min-w-0 flex-1 pb-14 md:pb-0">
          <Outlet />
        </main>
      </div>
      <MobileNav />
      <Login />
      <CommandPalette />
    </div>
  );
}
