import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { routeStatusPlugin } from "./vite.routePlugin";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEV_PORT = 3000;
const PREVIEW_PORT = 4173;

/**
 * Exact host allowlist for the dev and preview servers.
 *
 * Vite 7 already accepts `localhost`, `*.localhost` and IP literals
 * (127.0.0.1, [::1], LAN addresses) without configuration — see
 * `isHostAllowedInternal` in vite/dist/node — so loopback needs no entry here.
 *
 * Everything else is listed explicitly:
 * - The sandbox preview hostnames are derived from the real `E2B_SANDBOX_ID`
 *   environment variable, one per served port:
 *     `${DEV_PORT}-${E2B_SANDBOX_ID}.e2b.app`      (dev server)
 *     `${PREVIEW_PORT}-${E2B_SANDBOX_ID}.e2b.app`  (vite preview)
 *   No wildcard is used, so unrelated `*.e2b.app` hostnames are rejected.
 * - Additional hosts (staging, custom domains) are supplied explicitly:
 *     PREVIEW_ALLOWED_HOSTS="staging.example.com,qa.example.test"
 *
 * With no sandbox id and no PREVIEW_ALLOWED_HOSTS, only loopback works — a safe
 * default for an unpreviewed clone.
 */
function resolveAllowedHosts(): string[] {
  const hosts = new Set<string>();

  const sandboxId = (process.env.E2B_SANDBOX_ID ?? "").trim();
  if (sandboxId) {
    hosts.add(`${DEV_PORT}-${sandboxId}.e2b.app`);
    hosts.add(`${PREVIEW_PORT}-${sandboxId}.e2b.app`);
  }

  for (const entry of (process.env.PREVIEW_ALLOWED_HOSTS ?? "").split(",")) {
    const host = entry.trim().toLowerCase();
    if (host) hosts.add(host);
  }

  return [...hosts];
}

const allowedHosts = resolveAllowedHosts();

// https://vite.dev/config/
export default defineConfig({
  // `mpa` disables Vite's blanket "rewrite everything to /index.html with 200"
  // SPA fallback. Route resolution is handled explicitly by routeStatusPlugin,
  // which serves valid routes with 200, unknown routes with 404 and never lets
  // a missing .js/.css/.png fall back to HTML.
  appType: "mpa",
  plugins: [
    react(),
    tailwindcss(),
    // `vite-plugin-singlefile` otherwise forces `base: "./"` on the inlined
    // bundle, which rewrites every public asset URL in the generated CSS to a
    // RELATIVE path (`./fonts/…`, `./images/noise_1noise.avif`). That resolves
    // correctly on `/` but breaks on every nested route:
    // `/production/<slug>` requests `/production/fonts/…` → 404, so production
    // pages lose their fonts and the grain overlay. Keep the single-file
    // inlining, but serve public assets from the absolute site root.
    viteSingleFile({ overrideConfig: { base: "/" } }),
    routeStatusPlugin(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    // Bind to all interfaces so the sandbox preview proxy can reach the server.
    host: "0.0.0.0",
    port: DEV_PORT,
    strictPort: true,
    // Explicit allowlist instead of allowing every Host header.
    allowedHosts,
  },
  preview: {
    host: "0.0.0.0",
    port: PREVIEW_PORT,
    strictPort: true,
    allowedHosts,
  },
});
