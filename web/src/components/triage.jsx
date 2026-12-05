// Explainability widgets shared by the request drawer, SOS preview and Triage Lab.
import { Fragment } from "react";
import { motion } from "motion/react";
import { CATEGORY_COLOR, PRIORITY } from "../lib/priority.js";
import { LEXICON, EMOTIONS } from "@shared/triage.js";
import { cx } from "../lib/format.js";

const T = LEXICON.thresholds;
export const CATEGORY_LABEL = { threat: "Threat to life", vulnerable: "Vulnerable person", medical: "Medical", needs: "Basic needs", tone: "Tone", scale: "Scale", deescalate: "Lowers urgency" };

export function HighlightedMessage({ text, spans = [], className }) {
  const parts = [];
  let i = 0;
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    if (s.start < i) continue;
    if (s.start > i) parts.push({ text: text.slice(i, s.start) });
    parts.push({ text: text.slice(s.start, s.end), category: s.category });
    i = s.end;
  }
  if (i < text.length) parts.push({ text: text.slice(i) });
  return (
    <p className={cx("text-[15px] leading-relaxed text-fg", className)}>
      {parts.map((p, k) => p.category ? (
        <mark
          key={k}
          title={CATEGORY_LABEL[p.category]}
          className="rounded-[4px] px-0.5 text-fg"
          style={{ background: `color-mix(in srgb, ${CATEGORY_COLOR[p.category]} 22%, transparent)`, boxShadow: `inset 0 -2px 0 ${CATEGORY_COLOR[p.category]}` }}
        >{p.text}</mark>
      ) : <Fragment key={k}>{p.text}</Fragment>)}
    </p>
  );
}

// Stacked bar: each positive signal adds its weight; de-escalating signals pull the score back.
export function ScoreBar({ triage, animate = true }) {
  const pos = triage.reasons.filter((r) => r.weight > 0);
  const neg = triage.reasons.filter((r) => r.weight < 0).reduce((a, r) => a + r.weight, 0);
  const meta = PRIORITY[triage.priority];
  let x = 0;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[13px] text-muted">Urgency score</span>
        <span className="num text-[22px] font-semibold leading-none" style={{ color: meta.color }}>{triage.score.toFixed(2)}</span>
      </div>
      <div className="relative h-3 rounded-full bg-ink-700">
        <div className="absolute inset-0 overflow-hidden rounded-full">
          {pos.map((r) => {
            const left = Math.min(1, x), w = Math.max(0, Math.min(1, x + r.weight) - left);
            x += r.weight;
            return (
              <motion.div
                key={r.id}
                className="absolute inset-y-0 border-r border-ink-900/70"
                style={{ left: `${left * 100}%`, background: CATEGORY_COLOR[r.category] }}
                initial={animate ? { width: 0 } : false}
                animate={{ width: `${w * 100}%` }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              />
            );
          })}
          {neg < 0 ? (
            <div className="absolute inset-y-0 bg-ok/25" style={{ left: `${Math.max(0, triage.score) * 100}%`, width: `${Math.min(1, -neg) * 100}%` }} title="Removed by de-escalating words" />
          ) : null}
        </div>
        {[["P3", T.P3], ["P2", T.P2], ["P1", T.P1]].map(([p, v]) => (
          <div key={p} className="absolute -top-1 -bottom-1 w-px bg-fg/50" style={{ left: `${v * 100}%` }}>
            <span className="num absolute top-4 -translate-x-1/2 text-[10px] text-faint">{p} {v}</span>
          </div>
        ))}
      </div>
      <div className="h-5" />
    </div>
  );
}

export function ReasonList({ reasons, compact }) {
  if (!reasons.length) return <p className="text-[13px] text-muted">No urgency signals found. This reads as a general or low-risk message.</p>;
  const max = Math.max(...reasons.map((r) => Math.abs(r.weight)), 0.3);
  return (
    <ul className="space-y-2">
      {reasons.map((r) => (
        <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[13px] font-medium text-fg">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: CATEGORY_COLOR[r.category] }} aria-hidden />
              {r.label}
            </p>
            {!compact && r.terms.length ? <p className="truncate pl-4 text-xs text-faint">“{r.terms.join("”, “")}”</p> : null}
          </div>
          <span className={cx("num text-[13px]", r.weight < 0 ? "text-ok" : "text-fg")}>{r.weight > 0 ? "+" : ""}{r.weight.toFixed(2)}</span>
          <div className="col-span-2 h-1 rounded-full bg-ink-700">
            <div className="h-1 rounded-full" style={{ width: `${(Math.abs(r.weight) / max) * 100}%`, background: CATEGORY_COLOR[r.category], opacity: r.weight < 0 ? 0.6 : 1 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const EMO_COLOR = { fear: "#C9A7FF", sadness: "#7FA8FF", anger: "#FF7A59", disgust: "#9BC26B", joy: "#FFD166" };
export function EmotionBars({ emotions, sentiment }) {
  const any = EMOTIONS.some((e) => emotions?.[e] > 0);
  return (
    <div className="space-y-1.5">
      {EMOTIONS.map((e) => (
        <div key={e} className="grid grid-cols-[64px_1fr_36px] items-center gap-2 text-xs">
          <span className="capitalize text-muted">{e}</span>
          <div className="h-1.5 rounded-full bg-ink-700">
            <motion.div className="h-1.5 rounded-full" style={{ background: EMO_COLOR[e] }} initial={{ width: 0 }} animate={{ width: `${(emotions?.[e] || 0) * 100}%` }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} />
          </div>
          <span className="num text-right text-faint">{Math.round((emotions?.[e] || 0) * 100)}%</span>
        </div>
      ))}
      <p className="pt-1 text-xs text-faint">
        {any ? "Share of emotion words found." : "No emotion words found."} Tone <span className="num text-muted">{sentiment?.toFixed(2)}</span> (−1 distressed, +1 calm)
      </p>
    </div>
  );
}
