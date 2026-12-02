import { defineConfig, createLogger, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Intercept Vite's own logger to suppress proxy ECONNREFUSED noise.
// The backend takes ~30 seconds to load 19 documents from S3 — the frontend
// starts polling immediately but the proxy errors during that window are
// harmless and clutter the terminal. Suppress them here at the source.
const logger = createLogger();
const _origError = logger.error.bind(logger);
logger.error = (msg, options) => {
  if (
    typeof msg === "string" &&
    (msg.includes("ECONNREFUSED") ||
      msg.includes("http proxy error") ||
      msg.includes("proxy") && msg.includes("error"))
  ) {
    return; // silently ignore backend-not-ready proxy errors
  }
  _origError(msg, options);
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendUrl = env.VITE_BACKEND_URL || "http://127.0.0.1:8000";
  const devPort = Number(env.VITE_DEV_PORT) || 5173;

  return {
    customLogger: logger,
    plugins: [react()],
    server: {
      port: devPort,
      proxy: {
        "/api": {
          target: backendUrl,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
          configure: (proxy) => {
            // Second layer: prevent http-proxy from emitting unhandled errors
            proxy.on("error", () => {});
          },
        },
      },
    },
  };
});
