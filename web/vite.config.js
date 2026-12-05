import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const INTAKE = process.env.INTAKE_URL || "http://127.0.0.1:4000";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@shared": fileURLToPath(new URL("../shared", import.meta.url)) } },
  server: {
    port: 5173,
    fs: { allow: [".."] },
    proxy: {
      "/api": INTAKE,
      "/socket.io": { target: INTAKE, ws: true },
      "/triage-api": { target: process.env.TRIAGE_URL || "http://127.0.0.1:5001", rewrite: (p) => p.replace(/^\/triage-api/, "") },
    },
  },
  // Pre-bundle everything up front so a lazy route never triggers a mid-demo reload.
  optimizeDeps: {
    include: ["three", "@react-three/fiber", "@react-three/drei", "motion/react", "recharts", "cmdk", "@dnd-kit/core", "socket.io-client", "sonner", "lucide-react", "react-router-dom", "@reduxjs/toolkit", "react-redux"],
  },
  preview: { port: 5173, proxy: {
    "/api": INTAKE,
    "/socket.io": { target: INTAKE, ws: true },
    "/triage-api": { target: process.env.TRIAGE_URL || "http://127.0.0.1:5001", rewrite: (p) => p.replace(/^\/triage-api/, "") },
  } },
  build: { chunkSizeWarningLimit: 1600 },
});
