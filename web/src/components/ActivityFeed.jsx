import { useSelector, useDispatch } from "react-redux";
import { AnimatePresence, motion } from "motion/react";
import { Layers, Navigation, Check, Zap, Info, Radio, UserCheck } from "lucide-react";
import { actions } from "../store/index.js";
import { PRIORITY } from "../lib/priority.js";
import { clock } from "../lib/format.js";

const KIND = {
  new: { icon: Radio, color: null },
  merged: { icon: Layers, color: "#7FA8FF" },
  assigned: { icon: UserCheck, color: "#7FA8FF" },
  enroute: { icon: Navigation, color: "#3D7BFF" },
  rescued: { icon: Check, color: "#3BD671" },
  surge: { icon: Zap, color: "#FF9F43" },
  system: { icon: Info, color: "#9AA1AB" },
};

export default function ActivityFeed({ limit = 14 }) {
  const feed = useSelector((s) => s.live.feed);
  const d = useDispatch();
  return (
    <ol className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5" aria-label="Activity" aria-live="polite">
      <AnimatePresence initial={false}>
        {feed.slice(0, limit).map((e) => {
          const k = KIND[e.kind] || KIND.system;
          const color = e.kind === "new" && e.priority ? PRIORITY[e.priority].color : k.color;
          const Icon = k.icon;
          return (
            <motion.li
              key={`${e.at}-${e.text}`}
              layout="position"
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <button
                disabled={!e.id}
                onClick={() => e.id && d(actions.ui.select(e.into || e.id))}
                className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-[12.5px] transition-colors enabled:hover:bg-ink-750"
              >
                <Icon className="mt-0.5 size-3.5 shrink-0" style={{ color }} aria-hidden />
                <span className="min-w-0 flex-1 text-muted">{e.text}</span>
                <span className="num shrink-0 text-[11px] text-faint">{clock(e.at)}</span>
              </button>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}
