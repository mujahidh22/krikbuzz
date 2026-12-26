import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ["DEV_PORT", "API_PROXY_TARGET"])
  const target = env.API_PROXY_TARGET || "http://127.0.0.1:3100"
  // Preserve the browser Host/Origin pair for the API's WebSocket origin check.
  const proxy = {
    "/api": { target },
    "/ws": { target, ws: true }
  }
  return {
    server: { port: Number(env.DEV_PORT || 5173), strictPort: true, proxy },
    preview: { proxy }
  }
})
