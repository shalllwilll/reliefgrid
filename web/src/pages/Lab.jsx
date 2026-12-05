import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { motion } from "motion/react";
import { Play, Server, Globe } from "lucide-react";
import { triage, LEXICON, toneScore } from "@shared/triage.js";
import { api } from "../data/connection.js";
import { HighlightedMessage, ScoreBar, ReasonList, EmotionBars, CATEGORY_LABEL } from "../components/triage.jsx";
import { Button, PriorityBadge, PanelHeader } from "../components/ui.jsx";
import { CATEGORY_COLOR, PRIORITY, PRIORITIES } from "../lib/priority.js";
import { cx } from "../lib/format.js";

const SAMPLES = [
  { label: "Trapped family", text: "Please help, we are trapped on the roof, water is rising fast. 6 people including a 3 months old baby and my grandmother." },
  { label: "Medical", text: "My father is unconscious and has chest pain. We are stuck on the first floor, no boats have come." },
  { label: "Food, no danger", text: "No food or drinking water for two days at the relief camp in Kalady, around 40 families." },
  { label: "Already safe", text: "We are safe now at my uncle's house in Thrissur, thank you. Please remove our earlier request." },
  { label: "Volunteer offer", text: "I have a fishing boat and can help with rescue near Paravur. Contact me." },
];

const STEPS = [
  { id: "norm", title: "Normalise", body: "Lower-case the text and split it into words. Matching is whole-word, so “roof” never matches inside “proof”." },
  { id: "match", title: "Match the lexicon", body: "Each rule lists phrases for one signal. Matches are highlighted by category." },
  { id: "weigh", title: "Weigh each signal", body: "Every rule that fires adds its weight once. De-escalating rules subtract." },
  { id: "context", title: "Add scale and tone", body: "More people adds up to +0.12. A distressed tone (VADER compound below zero) adds up to +0.12." },
  { id: "score", title: "Score and threshold", body: `Sum clamped to 0–1. P1 at ${LEXICON.thresholds.P1}, P2 at ${LEXICON.thresholds.P2}, P3 at ${LEXICON.thresholds.P3}, otherwise P4.` },
];

function Step({ i, active, title, body, children }) {
  return (
    <li className={cx("grid grid-cols-[28px_1fr] gap-4 transition-[opacity,translate] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]", active ? "opacity-100" : "translate-y-1.5 opacity-30")}>
      <div className="flex flex-col items-center">
        <span className={cx("num grid size-7 place-items-center rounded-full border text-xs font-semibold transition-colors duration-500", active ? "border-signal bg-signal text-white" : "border-line-strong text-faint")}>{i + 1}</span>
        {i < STEPS.length - 1 ? <span className={cx("mt-1 w-px flex-1 transition-colors duration-500", active ? "bg-signal/60" : "bg-line")} /> : null}
      </div>
      <div className="pb-7">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <p className="mt-0.5 max-w-[60ch] text-[13px] text-muted">{body}</p>
        {active ? <div className="mt-3">{children}</div> : null}
      </div>
    </li>
  );
}

export default function Lab() {
  const [text, setText] = useState(SAMPLES[0].text);
  const [run, setRun] = useState({ text: SAMPLES[0].text, key: 1 });
  const [stage, setStage] = useState(0);
  const [server, setServer] = useState(null);
  const mode = useSelector((s) => s.session.mode);

  const local = useMemo(() => triage(run.text), [run]);
  const words = useMemo(() => run.text.toLowerCase().match(/[a-z']+|\d+/g) || [], [run]);
  const tone = useMemo(() => toneScore(run.text), [run]);

  useEffect(() => {
    setStage(0);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setStage(STEPS.length); return undefined; }
    const timers = STEPS.map((_, i) => setTimeout(() => setStage(i + 1), 350 + i * 650));
    setServer(null);
    api().preview(run.text).then((r) => setServer(r)).catch(() => setServer({ error: true }));
    return () => timers.forEach(clearTimeout);
  }, [run]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) api().preview(run.text).then(setServer).catch(() => setServer({ error: true }));
  }, [run]);

  const go = () => setRun({ text: text.trim() || SAMPLES[0].text, key: Date.now() });
  const meta = PRIORITY[local.priority];

  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <section className="panel p-5">
          <h2 className="font-condensed text-[28px] font-bold leading-tight">How a plea becomes a priority</h2>
          <p className="mt-1 max-w-[70ch] text-sm text-muted">The triage service is rule-based and explainable: every point of the score traces back to words in the message. Paste any message, or try one of these.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {SAMPLES.map((s) => (
              <button key={s.label} onClick={() => { setText(s.text); setRun({ text: s.text, key: Date.now() }); }} className={cx("h-8 rounded-full border px-3 text-[13px] transition-colors", run.text === s.text ? "border-signal bg-signal/10 text-fg" : "border-line-strong text-muted hover:text-fg")}>{s.label}</button>
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <label className="flex-1">
              <span className="sr-only">Message to triage</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go(); }} rows={3} className="w-full resize-none rounded-xl border border-line-strong bg-ink-900 px-4 py-3 text-[15px] leading-relaxed outline-none focus:border-signal" />
            </label>
            <Button variant="primary" size="lg" onClick={go} className="sm:self-start"><Play className="size-4" aria-hidden />Run triage</Button>
          </div>
        </section>

        <section className="panel p-5" aria-label="Pipeline">
          <ol key={run.key}>
            <Step i={0} active={stage >= 1} {...STEPS[0]}>
              <div className="flex flex-wrap gap-1">
                {words.slice(0, 48).map((w, k) => <motion.span key={k} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.012 }} className="num rounded-md bg-ink-700 px-1.5 py-0.5 text-[12px] text-muted">{w}</motion.span>)}
                <span className="num self-center pl-1 text-xs text-faint">{words.length} tokens</span>
              </div>
            </Step>
            <Step i={1} active={stage >= 2} {...STEPS[1]}>
              <div className="rounded-xl bg-ink-900 p-4"><HighlightedMessage text={run.text} spans={local.spans} /></div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                {[...new Set(local.spans.map((s) => s.category))].map((c) => <span key={c} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: CATEGORY_COLOR[c] }} />{CATEGORY_LABEL[c]}</span>)}
                {!local.spans.length ? <span>No lexicon phrases found.</span> : null}
              </div>
            </Step>
            <Step i={2} active={stage >= 3} {...STEPS[2]}>
              <ReasonList reasons={local.reasons.filter((r) => r.id !== "people" && r.id !== "sentiment")} />
            </Step>
            <Step i={3} active={stage >= 4} {...STEPS[3]}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line p-3">
                  <p className="text-xs text-muted">People detected</p>
                  <p className="num mt-1 text-xl font-semibold">{local.people ?? "none"}</p>
                  <p className="num text-xs text-faint">+{(local.reasons.find((r) => r.id === "people")?.weight ?? 0).toFixed(3)}</p>
                </div>
                <div className="rounded-xl border border-line p-3">
                  <p className="text-xs text-muted">Tone (compound)</p>
                  <p className={cx("num mt-1 text-xl font-semibold", tone < 0 ? "text-p2" : "text-ok")}>{tone.toFixed(2)}</p>
                  <p className="num text-xs text-faint">+{(local.reasons.find((r) => r.id === "sentiment")?.weight ?? 0).toFixed(3)}</p>
                </div>
              </div>
            </Step>
            <Step i={4} active={stage >= 5} {...STEPS[4]}>
              <ScoreBar triage={local} />
              <div className="mt-1 flex items-center gap-3">
                <PriorityBadge p={local.priority} />
                <span className="text-sm text-muted">{meta.label} priority. Needs: {local.needs.join(", ")}.</span>
              </div>
            </Step>
          </ol>
        </section>
      </div>

      <div className="space-y-4">
        <section className="panel overflow-hidden">
          <PanelHeader title="Two engines, one lexicon" />
          <div className="space-y-3 p-4">
            <p className="text-[13px] text-muted">Flask (Python, full VADER) scores live requests. The browser runs a JavaScript port of the same rules as a fallback. They should agree.</p>
            {[["Flask service", Server, server && !server.error && server.engine === "flask" ? server : null, mode === "sim" ? "Offline in demo mode" : server?.error ? "Unreachable" : server ? "Fell back to the browser" : "Asking…"], ["Browser engine", Globe, local, null]].map(([name, Icon, r, note]) => (
              <div key={name} className="flex items-center gap-3 rounded-xl border border-line p-3">
                <Icon className="size-4 text-faint" aria-hidden />
                <span className="flex-1 text-[13px] font-medium">{name}</span>
                {r ? <><span className="num text-[13px] text-muted">{r.score.toFixed(3)}</span><PriorityBadge p={r.priority} size="sm" /></> : <span className="text-xs text-faint">{note}</span>}
              </div>
            ))}
          </div>
        </section>
        <section className="panel overflow-hidden">
          <PanelHeader title="Emotion profile" />
          <div className="p-4"><EmotionBars emotions={local.emotions} sentiment={local.sentiment} /></div>
        </section>
        <section className="panel overflow-hidden">
          <PanelHeader title="Rules in the lexicon"><span className="num text-xs text-faint">{LEXICON.rules.length} rules · v{LEXICON.version}</span></PanelHeader>
          <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
            {LEXICON.rules.map((r) => {
              const hit = local.reasons.some((x) => x.id === r.id);
              return (
                <li key={r.id} className={cx("flex items-center gap-3 px-4 py-2 text-[13px]", hit ? "bg-ink-750" : "")}>
                  <span className="size-2 shrink-0 rounded-sm" style={{ background: CATEGORY_COLOR[r.category] }} aria-hidden />
                  <span className={cx("flex-1 truncate", hit ? "text-fg" : "text-muted")} title={r.terms.join(", ")}>{r.label}</span>
                  <span className={cx("num", r.weight < 0 ? "text-ok" : "text-faint")}>{r.weight > 0 ? "+" : ""}{r.weight.toFixed(2)}</span>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-line px-4 py-2.5 text-xs text-faint">Thresholds: {PRIORITIES.slice(0, 3).map((p) => `${p} ≥ ${LEXICON.thresholds[p]}`).join(" · ")}</p>
        </section>
      </div>
    </div>
  );
}
