// Signature element: a live ECG trace of the intake stream. Every incoming plea
// draws a spike; critical (P1) pleas spike red and tall, duplicates draw a small blip.
import { useEffect, useRef } from "react";
import { bus } from "../lib/bus.js";
import { PRIORITY } from "../lib/priority.js";

const AMP = { P1: 1, P2: 0.72, P3: 0.5, P4: 0.34 };

export default function PulseLine({ className, height = 36, speed = 46 }) {
  const canvas = useRef(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el.getContext("2d");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now();
    const beats = []; // { x, amp, color }
    let pending = [];

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = el.clientWidth; h = el.clientHeight;
      el.width = w * dpr; el.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);

    const off = bus.on("intake", ({ priority, merged }) => {
      // Space out spikes that arrive in the same frame so a surge reads as a rhythm.
      pending.push({ amp: merged ? 0.18 : AMP[priority], color: merged ? "#6B727D" : PRIORITY[priority].color });
    });

    // Lead-II style complex: small P, sharp QRS, rounded T. u in [0,1].
    const shape = (u) => {
      if (u < 0.18) return 0.12 * Math.sin((u / 0.18) * Math.PI);
      if (u < 0.26) return 0;
      if (u < 0.3) return -0.18 * ((u - 0.26) / 0.04);
      if (u < 0.36) return -0.18 + 1.18 * ((u - 0.3) / 0.06);
      if (u < 0.42) return 1 - 1.32 * ((u - 0.36) / 0.06);
      if (u < 0.46) return -0.32 + 0.32 * ((u - 0.42) / 0.04);
      if (u < 0.6) return 0;
      if (u < 0.86) return 0.22 * Math.sin(((u - 0.6) / 0.26) * Math.PI);
      return 0;
    };
    const SPAN = 54; // px per complex

    const draw = (now) => {
      const dt = Math.min(64, now - last) / 1000; last = now;
      const shift = reduce ? 0 : speed * dt;
      for (const b of beats) b.x -= shift;
      while (beats.length && beats[0].x < -SPAN) beats.shift();
      // Release one queued spike at a time, keeping a minimum gap at the leading edge.
      const lead = beats.length ? beats[beats.length - 1].x : -Infinity;
      if (pending.length && lead < w - 18) {
        const b = pending.shift();
        beats.push({ x: w - 4, ...b });
        if (pending.length > 40) pending = pending.slice(-40);
      }

      ctx.clearRect(0, 0, w, h);
      const mid = h * 0.62, amp = h * 0.56;
      // baseline
      ctx.lineWidth = 1.5; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(127,168,255,0.38)";
      ctx.beginPath();
      let x = 0;
      for (const b of beats) {
        if (b.x > x) { ctx.moveTo(x, mid); ctx.lineTo(b.x, mid); }
        x = Math.max(x, b.x + SPAN);
      }
      if (x < w) { ctx.moveTo(x, mid); ctx.lineTo(w, mid); }
      ctx.stroke();
      // complexes
      for (const b of beats) {
        const fade = Math.min(1, Math.max(0.15, (b.x + SPAN) / (w * 0.6)));
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = fade;
        ctx.shadowColor = b.color; ctx.shadowBlur = b.amp > 0.9 ? 10 : 4;
        ctx.beginPath();
        for (let i = 0; i <= SPAN; i += 1) {
          const y = mid - shape(i / SPAN) * amp * b.amp;
          if (i === 0) ctx.moveTo(b.x + i, y); else ctx.lineTo(b.x + i, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      // write head
      const head = beats.length && beats[beats.length - 1].x + SPAN > w - 6 ? beats[beats.length - 1].color : "#7FA8FF";
      ctx.fillStyle = head;
      ctx.beginPath(); ctx.arc(w - 3, mid, 2.2, 0, Math.PI * 2); ctx.fill();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); off(); };
  }, [speed]);

  return <canvas ref={canvas} className={className} style={{ height, width: "100%", display: "block" }} aria-hidden />;
}
