import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { Printer, RefreshCw, TriangleAlert } from "lucide-react";
import { api } from "../data/connection.js";
import { Button, Logo } from "../components/ui.jsx";
import { PRIORITIES, PRIORITY, STATUS } from "../lib/priority.js";
import { fmt } from "../lib/format.js";

const fmtDate = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

export default function Sitrep() {
  const [doc, setDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mode = useSelector((s) => s.session.mode);
  const teams = useSelector((s) => Object.values(s.teams.byId));
  const [params] = useSearchParams();

  const generate = useCallback(async () => {
    setBusy(true); setError("");
    try { setDoc(await api().sitrep()); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }, []);

  useEffect(() => { if (mode !== "connecting") generate(); }, [mode, generate, params]);

  const s = doc?.stats;
  return (
    <div className="mx-auto max-w-[900px] p-4 md:p-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted">A briefing for district officials, generated from live figures{doc ? ` by the ${doc.engine === "flask" || mode === "live" ? "triage service" : "browser engine"}` : ""}.</p>
        <div className="flex gap-2">
          <Button size="sm" onClick={generate} loading={busy}><RefreshCw className="size-3.5" aria-hidden />Regenerate</Button>
          <Button size="sm" variant="primary" onClick={() => window.print()} disabled={!doc}><Printer className="size-3.5" aria-hidden />Print or save PDF</Button>
        </div>
      </div>
      {error ? <p role="alert" className="mb-4 rounded-xl bg-alert/10 px-4 py-3 text-sm text-[#ff8a8a]">Could not generate the report: {error} Try Regenerate.</p> : null}

      <article className="print-sheet rounded-2xl border border-line bg-[#f4f2ee] px-6 py-8 text-[#14161b] shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] md:px-12 md:py-12">
        {!s ? (
          <div className="space-y-4" aria-busy="true">{[60, 90, 75, 85, 40].map((w, i) => <div key={i} className="h-4 animate-pulse rounded bg-black/10" style={{ width: `${w}%` }} />)}</div>
        ) : (
          <>
            <header className="flex items-start justify-between gap-6 border-b-2 border-[#14161b] pb-5">
              <div>
                <h1 className="font-condensed text-[40px] font-bold leading-none tracking-[-0.02em]">Situation report</h1>
                <p className="mt-2 text-sm text-[#4a4f59]">Flood response, Kerala · {fmtDate(doc.generatedAt)} IST</p>
              </div>
              <Logo className="size-10 shrink-0" />
            </header>

            <section className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-black/15 py-6 sm:grid-cols-4">
              {[["Requests", s.total], ["Open", s.open], ["People waiting", s.peopleWaiting], ["People rescued", s.peopleRescued]].map(([k, v]) => (
                <div key={k}>
                  <p className="text-xs uppercase tracking-[0.06em] text-[#5c616b]">{k}</p>
                  <p className="num mt-1 text-[28px] font-semibold leading-none">{fmt(v)}</p>
                </div>
              ))}
            </section>

            <section className="py-6">
              <h2 className="mb-3 text-lg font-bold">Summary</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed">{doc.report.summary.map((l) => <li key={l}>{l}</li>)}</ul>
            </section>

            <section className="grid gap-8 border-t border-black/15 py-6 md:grid-cols-2">
              <div>
                <h2 className="mb-3 text-lg font-bold">Open requests by priority</h2>
                <table className="w-full text-sm">
                  <tbody>
                    {PRIORITIES.map((p) => (
                      <tr key={p} className="border-b border-black/10">
                        <td className="py-1.5"><span className="mr-2 inline-block size-2.5 rounded-sm align-middle" style={{ background: PRIORITY[p].color }} />{p} {PRIORITY[p].label}</td>
                        <td className="num py-1.5 text-right font-semibold">{s.openByPriority[p]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h2 className="mb-3 text-lg font-bold">Hotspots</h2>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-[#5c616b]"><th className="pb-1 font-medium">District</th><th className="pb-1 text-right font-medium">Open</th><th className="pb-1 text-right font-medium">Critical</th><th className="pb-1 text-right font-medium">People</th></tr></thead>
                  <tbody>
                    {s.hotspots.slice(0, 6).map((h) => (
                      <tr key={h.district} className="border-t border-black/10">
                        <td className="py-1.5">{h.district}</td>
                        <td className="num py-1.5 text-right">{h.open}</td>
                        <td className="num py-1.5 text-right font-semibold text-[#c62020]">{h.critical}</td>
                        <td className="num py-1.5 text-right">{fmt(h.people)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="border-t border-black/15 py-6">
              <h2 className="mb-3 text-lg font-bold">Teams</h2>
              <p className="text-[15px]"><span className="num font-semibold">{s.teamsOut}</span> of <span className="num">{s.teamsTotal}</span> teams deployed. Median time from report to rescue: <span className="num font-semibold">{s.responseMins.median ?? "–"}</span> minutes.</p>
              <p className="mt-2 text-sm text-[#4a4f59]">{teams.filter((t) => t.status !== "available").map((t) => `${t.name} (${STATUS[t.status]?.short || t.status}, ${t.ticket})`).join(" · ") || "No teams out."}</p>
              <p className="mt-2 text-sm text-[#4a4f59]">Needs flagged: {Object.entries(s.needs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ")}.</p>
            </section>

            <section className="rounded-xl bg-[#14161b] px-6 py-5 text-[#ededed]">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><TriangleAlert className="size-5 text-[#ff9f43]" aria-hidden />Recommendations</h2>
              <ol className="list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed">{doc.report.recommendations.map((l) => <li key={l}>{l}</li>)}</ol>
            </section>

            <footer className="mt-6 text-xs text-[#5c616b]">Generated by ReliefGrid from synthetic demonstration data. Figures are not from the 2018 floods. Recommendations are rule-based and need a coordinator’s judgement.</footer>
          </>
        )}
      </article>
    </div>
  );
}
