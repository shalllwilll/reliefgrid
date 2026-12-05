import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import Shell from "./components/Shell.jsx";

const Landing = lazy(() => import("./pages/Landing.jsx"));
const Command = lazy(() => import("./pages/Command.jsx"));
const Sos = lazy(() => import("./pages/Sos.jsx"));
const Dispatch = lazy(() => import("./pages/Dispatch.jsx"));
const Analytics = lazy(() => import("./pages/Analytics.jsx"));
const Lab = lazy(() => import("./pages/Lab.jsx"));
const Sitrep = lazy(() => import("./pages/Sitrep.jsx"));
const Ops = lazy(() => import("./pages/Ops.jsx"));

function PageFallback() {
  return (
    <div className="grid gap-4 p-5 md:grid-cols-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-24" />)}
      <div className="skeleton h-[60vh] md:col-span-3" />
      <div className="skeleton h-[60vh]" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/sos" element={<Sos />} />
          <Route element={<Shell />}>
            <Route path="/command" element={<Command />} />
            <Route path="/dispatch" element={<Dispatch />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/lab" element={<Lab />} />
            <Route path="/sitrep" element={<Sitrep />} />
            <Route path="/ops" element={<Ops />} />
          </Route>
          <Route path="*" element={<Navigate to="/command" replace />} />
        </Routes>
      </Suspense>
      <Toaster
        position="bottom-right"
        theme="dark"
        toastOptions={{
          className: "!rounded-xl !border !border-line-strong !bg-ink-800 !text-fg !font-sans",
          descriptionClassName: "!text-muted",
        }}
      />
    </BrowserRouter>
  );
}
