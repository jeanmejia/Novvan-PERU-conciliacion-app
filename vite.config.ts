// @ts-expect-error -- no @types/node in the project; Vite runs this file in Node, where the module exists
import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

/** Output of a git command, or null outside a repository (or without git installed). */
function git(cmd: string): string | null {
  try {
    return execSync(`git ${cmd}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
}

/** Build date in Lima time, dd/mm/yyyy, whatever the time zone of the machine that builds. */
function fechaBuild(): string {
  return new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
}

/**
 * Build number shown under the version on the login: commits on the branch, short hash and date,
 * e.g. "4 · 998c6a8 · 17/12/2026"; "+" after the hash marks uncommitted changes. Without git, only the date.
 */
function numeroBuild(): string {
  const n = git("rev-list --count HEAD");
  const hash = git("rev-parse --short HEAD");
  if (!n || !hash) return fechaBuild();
  const cambios = git("status --porcelain") ? "+" : "";
  return `${n} · ${hash}${cambios} · ${fechaBuild()}`;
}

export default defineConfig({
  plugins: [react()],
  define: {
    // The version lives only in package.json: bump it with "npm version patch|minor|major"
    __VERSION__: JSON.stringify(pkg.version),
    __BUILD__: JSON.stringify(numeroBuild()),
  },
  server: {
    proxy: {
      "/acsconciliacion": { target: "http://localhost", changeOrigin: true },
    },
  },
});
