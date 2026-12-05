import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus, MapPin, Send, Check, Baby, Accessibility, HeartPulse, PersonStanding, Loader, ArrowLeft, Phone } from "lucide-react";
import { PLACES } from "@shared/places.js";
import { api } from "../data/connection.js";
import { usePreview } from "../lib/usePreview.js";
import { HighlightedMessage, ReasonList } from "../components/triage.jsx";
import { Button, Logo, PriorityBadge } from "../components/ui.jsx";
import { PRIORITY, STATUS } from "../lib/priority.js";
import { cx } from "../lib/format.js";

const CHIPS = [
  { id: "infant", label: "Baby or small child", icon: Baby, text: "a small baby is with us" },
  { id: "elderly", label: "Elderly person", icon: PersonStanding, text: "an elderly person is with us" },
  { id: "pregnant", label: "Pregnant woman", icon: HeartPulse, text: "a pregnant woman is with us" },
  { id: "disabled", label: "Disabled or bedridden", icon: Accessibility, text: "a disabled person who cannot walk is with us" },
];

function Gauge({ result, pending }) {
  const p = result?.priority;
  const meta = p ? PRIORITY[p] : null;
  const score = result?.score ?? 0;
  const R = 52, C = Math.PI * R;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 120 70" className="w-[120px] shrink-0" aria-hidden>
        <path d="M8 64 A52 52 0 0 1 112 64" fill="none" stroke="#1a1e27" strokeWidth="10" strokeLinecap="round" />
        <motion.path
          d="M8 64 A52 52 0 0 1 112 64" fill="none" stroke={meta?.color || "#2f3440"} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={C} initial={false} animate={{ strokeDashoffset: C * (1 - Math.min(1, score)) }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        />
        <text x="60" y="60" textAnchor="middle" className="num" fontSize="20" fontWeight="600" fill="#ededed">{result ? score.toFixed(2) : "–"}</text>
      </svg>
      <div className="min-w-0" aria-live="polite">
        {p ? <PriorityBadge p={p} /> : <span className="text-sm text-muted">Start typing to see how urgent this reads</span>}
        <p className="mt-1.5 text-xs text-faint">
          {pending ? <span className="inline-flex items-center gap-1"><Loader className="size-3 animate-spin" aria-hidden />Checking with the triage service</span>
            : result ? `Scored by ${result.engine === "flask" ? "the triage service" : "this browser"}. Coordinators see the same reasons.` : "Nothing is sent until you press Send."}
        </p>
      </div>
    </div>
  );
}

function Confirmation({ ticket, onReset }) {
  const live = useSelector((s) => s.requests.byId[ticket.request.id]) || ticket.request;
  const target = live.duplicateOf ? live.duplicateOf : live.id;
  const parent = useSelector((s) => s.requests.byId[target]) || live;
  const status = parent.status === "merged" ? "new" : parent.status;
  const steps = ["new", "assigned", "enroute", "rescued"];
  const idx = steps.indexOf(status);
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-ok/15 text-ok"><Check className="size-5" aria-hidden /></span>
        <div>
          <h2 className="font-condensed text-2xl font-bold">Request received</h2>
          <p className="text-sm text-muted">Stay where you are if it is safe. Keep your phone on.</p>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-ink-800 p-5">
        <p className="text-[13px] text-muted">Your ticket</p>
        <p className="num mt-0.5 text-3xl font-semibold tracking-[-0.01em]">{live.id}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <PriorityBadge p={parent.triage.priority} />
          {live.duplicateOf ? <span className="text-muted">Linked to an existing report, <span className="num text-fg">{live.duplicateOf}</span>, so rescuers see both.</span>
            : <span className="text-muted">Position <span className="num font-semibold text-fg">{ticket.queuePosition}</span> in the queue at this priority.</span>}
        </div>
        <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="Status">
          {steps.map((s, i) => (
            <li key={s}>
              <div className={cx("mb-1.5 h-1 rounded-full transition-colors duration-500", i <= idx ? (s === "rescued" ? "bg-ok" : "bg-signal") : "bg-ink-700")} />
              <p className={cx("text-[11.5px]", i <= idx ? "text-fg" : "text-faint")}>{STATUS[s].short}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-faint">This page updates live as a coordinator dispatches a team.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onReset}>Send another request</Button>
        <Link to="/command" className="inline-flex h-10 items-center rounded-[10px] px-4 text-sm text-muted hover:text-fg">Open the Command Center</Link>
      </div>
    </motion.div>
  );
}

export default function Sos() {
  const [message, setMessage] = useState("");
  const [people, setPeople] = useState(1);
  const [chips, setChips] = useState([]);
  const [place, setPlace] = useState("Chengannur");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ticket, setTicket] = useState(null);
  const mode = useSelector((s) => s.session.mode);

  const full = useMemo(() => [message.trim(), ...chips.map((c) => CHIPS.find((x) => x.id === c).text)].filter(Boolean).join(". "), [message, chips]);
  const { result, pending } = usePreview(full, people);
  const pl = PLACES.find((p) => p.name === place);

  const submit = async (e) => {
    e.preventDefault();
    if (full.length < 8) { setError("Describe what is happening in a few words, for example: water rising, 4 people on the roof."); return; }
    if (phone && phone.replace(/\D/g, "").length < 10) { setError("Enter a 10-digit phone number, or leave it blank."); return; }
    setBusy(true); setError("");
    try {
      const jitter = () => (Math.random() - 0.5) * 0.01;
      const res = await api().submit({ name: name || "Anonymous", phone: phone ? `+91${phone.replace(/\D/g, "").slice(-10)}` : "", message: full, people, place: pl.name, district: pl.district, lat: pl.lat + jitter(), lon: pl.lon + jitter(), source: "web" });
      setTicket(res);
    } catch (err) {
      setError(`${err.message} Your text is still here; try again, or call 112.`);
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-dvh bg-ink-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link to="/" className="flex items-center gap-2.5"><Logo className="size-7" /><span className="font-condensed text-lg font-bold">ReliefGrid</span></Link>
        <a href="tel:112" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[13px] text-muted hover:text-fg"><Phone className="size-3.5" aria-hidden />Emergency 112</a>
      </header>
      <main className="mx-auto grid max-w-5xl gap-6 px-5 pb-16 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
        <AnimatePresence mode="wait">
          {ticket ? (
            <Confirmation key="done" ticket={ticket} onReset={() => { setTicket(null); setMessage(""); setChips([]); setPeople(1); }} />
          ) : (
            <motion.form key="form" onSubmit={submit} exit={{ opacity: 0, y: -8 }} className="space-y-6" noValidate>
              <div>
                <h1 className="font-condensed text-[40px] font-bold leading-[0.95] tracking-[-0.02em] sm:text-5xl">Ask for rescue</h1>
                <p className="mt-2 max-w-[52ch] text-[15px] text-muted">Tell us who is with you and what is happening. Your request is scored for urgency the moment it arrives, so the most dangerous situations reach a rescue team first.</p>
                {mode === "sim" ? <p className="mt-2 text-xs text-amber">Demo mode: requests stay in this browser.</p> : null}
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-medium">What is happening?</span>
                <textarea
                  value={message} onChange={(e) => setMessage(e.target.value)} rows={4} autoFocus
                  placeholder="Water is up to the first floor. 5 of us are on the roof, my father needs his medicine."
                  className="w-full resize-none rounded-xl border border-line-strong bg-ink-800 px-4 py-3 text-[15px] leading-relaxed outline-none transition-colors placeholder:text-faint focus:border-signal"
                />
              </label>

              <fieldset>
                <legend className="mb-2 text-sm font-medium">Who is with you?</legend>
                <div className="flex flex-wrap gap-2">
                  {CHIPS.map(({ id, label, icon: Icon }) => {
                    const on = chips.includes(id);
                    return (
                      <button key={id} type="button" aria-pressed={on} onClick={() => setChips(on ? chips.filter((c) => c !== id) : [...chips, id])}
                        className={cx("inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-[13.5px] transition-colors", on ? "border-amber bg-amber/12 text-fg" : "border-line-strong text-muted hover:text-fg")}>
                        <Icon className={cx("size-4", on ? "text-amber" : "text-faint")} aria-hidden />{label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span id="people-label" className="mb-2 block text-sm font-medium">Number of people</span>
                  <div className="flex h-11 items-center rounded-xl border border-line-strong bg-ink-800" role="group" aria-labelledby="people-label">
                    <button type="button" onClick={() => setPeople((n) => Math.max(1, n - 1))} className="grid h-full w-11 place-items-center text-muted hover:text-fg" aria-label="One fewer"><Minus className="size-4" /></button>
                    <span className="num flex-1 text-center text-lg font-semibold" aria-live="polite">{people}</span>
                    <button type="button" onClick={() => setPeople((n) => Math.min(200, n + 1))} className="grid h-full w-11 place-items-center text-muted hover:text-fg" aria-label="One more"><Plus className="size-4" /></button>
                  </div>
                </div>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Where are you?</span>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
                    <select value={place} onChange={(e) => setPlace(e.target.value)} className="h-11 w-full appearance-none rounded-xl border border-line-strong bg-ink-800 pl-9 pr-3 text-[15px] outline-none focus:border-signal">
                      {PLACES.map((p) => <option key={p.name} value={p.name}>{p.name}, {p.district}</option>)}
                    </select>
                  </div>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Your name <span className="font-normal text-faint">(optional)</span></span>
                  <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="h-11 w-full rounded-xl border border-line-strong bg-ink-800 px-3 text-[15px] outline-none focus:border-signal" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Phone <span className="font-normal text-faint">(so rescuers can call)</span></span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" className="num h-11 w-full rounded-xl border border-line-strong bg-ink-800 px-3 text-[15px] outline-none placeholder:text-faint focus:border-signal" />
                </label>
              </div>

              {error ? <p role="alert" className="rounded-xl bg-alert/10 px-4 py-3 text-sm text-[#ff8a8a]">{error}</p> : null}
              <Button type="submit" variant="danger" size="lg" className="w-full sm:w-auto" loading={busy}><Send className="size-4" aria-hidden />Send rescue request</Button>
            </motion.form>
          )}
        </AnimatePresence>

        <aside className="h-fit space-y-5 rounded-2xl border border-line bg-ink-800 p-5 lg:sticky lg:top-6" aria-label="Live urgency preview">
          <h2 className="text-sm font-semibold">How a coordinator will see this</h2>
          <Gauge result={result} pending={pending} />
          {result ? (
            <>
              <div className="rounded-xl bg-ink-900 p-4"><HighlightedMessage text={full} spans={result.spans} className="text-[14px]" /></div>
              <ReasonList reasons={result.reasons} compact />
            </>
          ) : (
            <p className="text-[13px] leading-relaxed text-faint">Words about danger (trapped, water rising), vulnerable people (baby, elderly, pregnant) and medical needs raise the score. Words like “safe” or offers of help lower it.</p>
          )}
        </aside>
      </main>
      <footer className="mx-auto max-w-5xl px-5 pb-8 text-xs text-faint"><Link to="/" className="inline-flex items-center gap-1 hover:text-muted"><ArrowLeft className="size-3" aria-hidden />About ReliefGrid</Link> · A course project. In a real emergency, call 112.</footer>
    </div>
  );
}
