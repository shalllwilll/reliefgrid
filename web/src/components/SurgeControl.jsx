import { useState } from "react";
import { useSelector } from "react-redux";
import { Zap } from "lucide-react";
import { startSurge } from "./CommandPalette.jsx";
import { Button, Segmented } from "./ui.jsx";

// Load drill: fires a burst of synthetic pleas through the real pipeline.
export default function SurgeControl({ className }) {
  const surge = useSelector((s) => s.live.surge);
  const ops = useSelector((s) => s.live.ops);
  const [count, setCount] = useState(500);
  const [busy, setBusy] = useState(false);
  const active = surge?.active;
  const pct = surge ? Math.round((surge.sent / surge.total) * 100) : 0;

  return (
    <div className={`w-[288px] rounded-2xl border border-line-strong bg-ink-850/92 p-3.5 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-md ${className || ""}`}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold">Surge drill</h3>
          <p className="text-[11.5px] text-faint">Synthetic pleas, labelled as drill data</p>
        </div>
        {active ? <span className="num rounded-md bg-amber/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber">{ops ? ops.rps.toFixed(1) : "–"}/s</span> : null}
      </div>
      {active ? (
        <div aria-live="polite">
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="text-muted">Ingesting</span>
            <span className="num text-fg"><span className="font-semibold">{surge.sent}</span> / {surge.total}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-amber transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-[11.5px] text-faint">Watch the queue re-sort, duplicates merge, and Ops scale out.</p>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Segmented label="Drill size" value={count} onChange={setCount} options={[{ value: 100, label: "100" }, { value: 500, label: "500" }, { value: 1000, label: "1,000" }]} />
          <Button
            size="sm"
            className="flex-1 !bg-amber !text-ink-950 hover:!bg-[#ffb36b]"
            loading={busy}
            onClick={async () => { setBusy(true); await startSurge(count, count >= 1000 ? 60 : count >= 500 ? 45 : 20); setBusy(false); }}
          >
            <Zap className="size-3.5" aria-hidden /> Start
          </Button>
        </div>
      )}
    </div>
  );
}
