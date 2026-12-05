import { useEffect, useState } from "react";
import { triage } from "@shared/triage.js";
import { api } from "../data/connection.js";

// Live triage while typing: instant browser score, then the service's answer when it arrives.
export function usePreview(message, people, delay = 280) {
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const text = message.trim();
    if (text.length < 4) { setResult(null); return undefined; }
    setResult(triage(text, people || null));
    setPending(true);
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const r = await api().preview(text, people);
        if (alive) setResult(r && r.priority ? (people && !r.people ? triage(text, people) : r) : triage(text, people || null));
      } catch { /* keep the browser score */ } finally { if (alive) setPending(false); }
    }, delay);
    return () => { alive = false; clearTimeout(t); };
  }, [message, people, delay]);
  return { result, pending };
}
