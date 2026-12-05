import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AnimatePresence, motion } from "motion/react";
import { ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { actions } from "../store/index.js";
import { api, flushPending } from "../data/connection.js";
import { Button } from "./ui.jsx";

export default function Login() {
  const open = useSelector((s) => s.session.loginOpen);
  const mode = useSelector((s) => s.session.mode);
  const d = useDispatch();
  const [email, setEmail] = useState("coordinator@reliefgrid.demo");
  const [password, setPassword] = useState("relief2018");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const first = useRef(null);

  useEffect(() => { if (open) { setError(""); setTimeout(() => first.current?.focus(), 30); } }, [open]);

  const close = () => { d(actions.session.loginOpen(false)); flushPending(false); };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const res = await api().login(email.trim(), password);
      d(actions.session.signedIn(res));
      toast.success(`Signed in as ${res.user.name}.`);
      flushPending(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <motion.form
            onSubmit={submit}
            role="dialog" aria-modal="true" aria-labelledby="login-title"
            initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[400px] rounded-2xl border border-line-strong bg-ink-800 p-6 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]"
          >
            <div className="mb-5 flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-signal/15 text-signal-soft"><ShieldCheck className="size-5" aria-hidden /></span>
                <div>
                  <h2 id="login-title" className="font-condensed text-xl font-bold">Coordinator sign-in</h2>
                  <p className="text-[13px] text-muted">Assigning teams and running drills need a session.</p>
                </div>
              </div>
              <button type="button" onClick={close} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-ink-700 hover:text-fg" aria-label="Close"><X className="size-4" /></button>
            </div>
            <label className="mb-3 block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Email</span>
              <input ref={first} value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" required className="h-10 w-full rounded-[10px] border border-line-strong bg-ink-900 px-3 text-sm outline-none transition-colors focus:border-signal" />
            </label>
            <label className="mb-4 block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Password</span>
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required className="h-10 w-full rounded-[10px] border border-line-strong bg-ink-900 px-3 text-sm outline-none transition-colors focus:border-signal" />
            </label>
            {error ? <p role="alert" className="mb-3 rounded-lg bg-alert/10 px-3 py-2 text-[13px] text-[#ff8a8a]">{error}</p> : null}
            <Button type="submit" variant="primary" className="w-full" loading={busy}>Sign in</Button>
            <p className="mt-3 text-center text-xs text-faint">
              Demo account prefilled · {mode === "live" ? "JWT issued by the intake API" : "checked by the browser engine"}
            </p>
          </motion.form>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
