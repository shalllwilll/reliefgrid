import { forwardRef, useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { Loader } from "lucide-react";
import { PRIORITY, STATUS } from "../lib/priority.js";
import { cx } from "../lib/format.js";

const VARIANTS = {
  primary: "bg-signal text-white hover:bg-[#5a8fff] active:bg-[#336be0] shadow-[0_6px_18px_-8px_rgba(61,123,255,0.7)]",
  danger: "bg-alert text-white hover:bg-[#ff5555] active:bg-[#e83030]",
  secondary: "bg-ink-700 text-fg hover:bg-[#222735] border border-line-strong",
  ghost: "text-muted hover:text-fg hover:bg-ink-750",
};
const SIZES = { sm: "h-8 px-3 text-[13px] gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-12 px-5 text-[15px] gap-2" };

export const Button = forwardRef(function Button({ variant = "secondary", size = "md", loading, disabled, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center rounded-[10px] font-medium transition-[background-color,color,box-shadow,transform] duration-150 active:translate-y-px disabled:opacity-45 disabled:active:translate-y-0",
        VARIANTS[variant], SIZES[size], className,
      )}
      {...rest}
    >
      {loading ? <Loader className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

export function PriorityBadge({ p, size = "md", showLabel = true }) {
  const meta = PRIORITY[p];
  const Icon = meta.icon;
  return (
    <span
      className={cx("inline-flex shrink-0 items-center gap-1 rounded-md font-semibold", size === "sm" ? "h-5 px-1.5 text-[11px]" : "h-6 px-2 text-xs")}
      style={{ color: meta.color, background: `color-mix(in srgb, ${meta.color} 14%, transparent)` }}
    >
      <Icon className={size === "sm" ? "size-3" : "size-3.5"} aria-hidden strokeWidth={2.4} />
      <span className="num">{p}</span>
      {showLabel && size !== "sm" ? <span className="font-medium opacity-90">{meta.label}</span> : null}
    </span>
  );
}

export function StatusPill({ status }) {
  const s = STATUS[status] || STATUS.new;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="size-1.5 rounded-full" style={{ background: s.color }} aria-hidden />
      {s.short}
    </span>
  );
}

export function Kbd({ children }) {
  return <kbd className="num inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-strong bg-ink-800 px-1 text-[10px] text-muted">{children}</kbd>;
}

// Counts from the previous value to the next one, without re-rendering React per frame.
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString("en-IN"), className, duration = 0.9 }) {
  const ref = useRef(null);
  const prev = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (value == null || !ref.current) return;
    if (reduce) { ref.current.textContent = format(value); prev.current = value; return; }
    const ctrl = animate(prev.current, value, {
      duration, ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v); },
    });
    prev.current = value;
    return () => ctrl.stop();
  }, [value, duration, reduce, format]);
  return <span ref={ref} className={cx("num", className)}>{value == null ? "–" : format(prev.current)}</span>;
}

export function PanelHeader({ title, children, className }) {
  return (
    <div className={cx("flex min-h-12 items-center justify-between gap-3 border-b border-line px-4", className)}>
      <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[10px] border border-line bg-ink-850 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("h-7 rounded-lg px-2.5 text-xs font-medium transition-colors", value === o.value ? "bg-ink-700 text-fg" : "text-muted hover:text-fg")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, className }) {
  return (
    <div className={cx("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      {Icon ? <Icon className="size-5 text-faint" aria-hidden /> : null}
      <p className="text-sm font-medium text-fg">{title}</p>
      {children ? <p className="max-w-[36ch] text-[13px] text-muted">{children}</p> : null}
    </div>
  );
}

export function useNow(interval = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), interval); return () => clearInterval(t); }, [interval]);
  return now;
}

export function Logo({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0d0f13" />
      <path d="M4 18h6l2.5-7 4 13 3-9 1.5 3H28" fill="none" stroke="#FF3B3B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
