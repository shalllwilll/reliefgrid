import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, Smartphone, MessageSquare, Sparkles, Layers, Navigation, FileText } from "lucide-react";
import KeralaMap from "../three/KeralaMap.jsx";
import PulseLine from "../components/PulseLine.jsx";
import { CountUp, Logo } from "../components/ui.jsx";

const ease = [0.16, 1, 0.3, 1];

const FLOW = [
  { icon: MessageSquare, title: "A plea arrives", body: "By SMS, WhatsApp, helpline or web form, in the person's own words.", to: "/sos" },
  { icon: Sparkles, title: "Triage scores it", body: "Explainable rules weigh danger, vulnerable people and tone into P1–P4.", to: "/lab" },
  { icon: Layers, title: "Duplicates merge", body: "Same phone, same street, same story: one case, every report attached.", to: "/command" },
  { icon: Navigation, title: "A team is sent", body: "The nearest free boat or medic, with an ETA, tracked to the rescue.", to: "/dispatch" },
  { icon: FileText, title: "Officials are briefed", body: "A situation report written from the live numbers, ready to print.", to: "/sitrep" },
];

const STACK = [
  ["Front end", "React, Redux Toolkit, Tailwind, three.js"],
  ["Intake API", "Node.js, Express, Socket.IO, MongoDB, JWT"],
  ["Triage service", "Python, Flask, VADER sentiment, pytest"],
  ["Core service", "Django, SQLite, Django admin"],
  ["Operations", "Docker, Kubernetes with autoscaling, GitHub Actions"],
];

function LiveStrip() {
  const s = useSelector((st) => st.live.stats);
  const mode = useSelector((st) => st.session.mode);
  return (
    <section className="border-y border-line bg-ink-950">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-condensed text-3xl font-bold">Running right now</h2>
          <p className="text-[13px] text-muted">{mode === "live" ? "Live from the intake API" : mode === "sim" ? "Simulated in this browser" : "Connecting"} · synthetic demo data</p>
        </div>
        <div className="my-6"><PulseLine height={64} speed={60} /></div>
        <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {[["Requests triaged", s?.total], ["Critical and open", s?.openByPriority.P1], ["Duplicates merged", s?.merged], ["People rescued", s?.peopleRescued]].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[13px] text-muted">{k}</dt>
              <dd className="mt-1 font-condensed text-[44px] font-bold leading-none"><CountUp value={v ?? 0} /></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="min-h-dvh bg-[#05070b] text-fg">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2.5"><Logo className="size-8" /><span className="font-condensed text-xl font-bold">ReliefGrid</span></Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link to="/lab" className="hidden rounded-lg px-3 py-2 text-muted hover:text-fg sm:block">How triage works</Link>
            <Link to="/command" className="rounded-lg px-3 py-2 font-medium text-fg hover:bg-white/5">Command Center</Link>
          </nav>
        </div>
      </header>

      <section className="relative h-[100svh] min-h-[640px] overflow-hidden">
        <KeralaMap variant="hero" layers={{ water: true, teams: true, labels: false }} className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#05070b_0%,rgba(5,7,11,0.88)_32%,rgba(5,7,11,0.1)_62%,transparent)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#05070b] to-transparent" />
        <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-center px-6">
          <motion.h1
            initial={{ opacity: 0, y: 24, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1, ease }}
            className="max-w-[13ch] font-condensed text-[56px] font-extrabold leading-[0.9] tracking-[-0.025em] sm:text-[80px] lg:text-[96px]"
          >
            When the water rises, the <span className="text-alert">urgent</span> call goes first.
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.25, ease }} className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted">
            ReliefGrid turns a flood of rescue requests into a ranked, deduplicated queue that coordinators can act on, and explains every decision it makes.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.4, ease }} className="mt-9 flex flex-wrap gap-3">
            <Link to="/command" className="group inline-flex h-12 items-center gap-2 rounded-xl bg-signal px-5 text-[15px] font-semibold text-white shadow-[0_10px_30px_-10px_rgba(61,123,255,0.8)] transition-colors hover:bg-[#5a8fff]">
              Open the Command Center <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
            <Link to="/sos" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/15 px-5 text-[15px] font-medium text-fg transition-colors hover:border-alert hover:text-white">
              <Smartphone className="size-4 text-alert" aria-hidden /> Send a test SOS
            </Link>
          </motion.div>
          <p className="absolute bottom-8 left-6 max-w-[46ch] text-xs text-faint">Each pillar is an open request, coloured by urgency. The water layer rises with demand. Relief is stylised; requests are synthetic.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24 md:py-32">
        <p className="max-w-[24ch] font-condensed text-[40px] font-bold leading-[1.02] tracking-[-0.02em] md:text-[60px]">
          In August 2018, Kerala's worst floods in a century killed <span className="text-alert">433</span> people and displaced about <span className="text-signal-soft">1.4 million</span>.
        </p>
        <div className="mt-12 grid gap-10 md:grid-cols-2">
          <p className="max-w-[56ch] text-[17px] leading-relaxed text-muted">
            Volunteers built <span className="text-fg">keralarescue.in</span> in about fourteen hours. Around 1,500 people joined to help, and the state adopted the site to collect requests for rescue and relief from people across Kerala.
          </p>
          <p className="max-w-[56ch] text-[17px] leading-relaxed text-muted">
            Any system like it meets the same hard problems at scale: thousands of requests in free text, the same family reported many times, and a handful of boats. ReliefGrid is a course project that explores how full-stack and AI techniques could help with each one.
          </p>
        </div>
        <p className="mt-8 text-xs text-faint">Sources: Kerala Post Disaster Needs Assessment (2018); PyCon India 2019 talk on keralarescue.in; ThePrint and The News Minute reporting.</p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24">
        <h2 className="max-w-[20ch] font-condensed text-[40px] font-bold leading-none tracking-[-0.02em]">From a message to a boat, in five moves</h2>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-5">
          {FLOW.map(({ icon: Icon, title, body, to }) => (
            <li key={title} className="bg-[#05070b]">
              <Link to={to} className="group flex h-full flex-col p-5 transition-colors hover:bg-ink-850">
                <Icon className="size-5 text-signal-soft" aria-hidden />
                <h3 className="mt-6 text-[17px] font-semibold">{title}</h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-muted">{body}</p>
                <span className="mt-5 inline-flex items-center gap-1 text-[13px] text-faint group-hover:text-fg">See it <ArrowRight className="size-3.5" aria-hidden /></span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <LiveStrip />

      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="font-condensed text-[40px] font-bold leading-none tracking-[-0.02em]">Built from the IBM Full Stack curriculum</h2>
          <p className="mt-4 max-w-[44ch] text-[15px] leading-relaxed text-muted">Three small services, one shared triage lexicon, and a front end that keeps working in the browser if the services go down.</p>
        </div>
        <dl className="divide-y divide-line border-y border-line">
          {STACK.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[140px_1fr] gap-4 py-4 text-[15px]">
              <dt className="font-medium">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-[13px] text-faint">
          <span>ReliefGrid · IBM Full Stack Software Developer capstone · synthetic data only</span>
          <Link to="/command" className="inline-flex items-center gap-1 font-medium text-fg hover:text-signal-soft">Enter the Command Center <ArrowRight className="size-3.5" aria-hidden /></Link>
        </div>
      </footer>
    </div>
  );
}
