import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  let apiTarget = (env.VITE_API_URL || 'http://localhost:3000').trim()
  // Proxying to 5173 loops to Vite itself and always fails with 503.
  if (/:5173\b/.test(apiTarget)) {
    console.warn(
      '[vite] VITE_API_URL must be the API (port 3000), not the Vite dev server. Using http://localhost:3000.'
    )
    apiTarget = 'http://localhost:3000'
  }

  return {
    plugins: [
      react({
        babel: {
          plugins: [['babel-plugin-react-compiler']],
        },
      }),
    ],
    server: {
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          configure(proxy) {
            proxy.on('error', (_err, _req, res) => {
              if (res && typeof res.writeHead === 'function' && !res.headersSent) {
                res.writeHead(503, { 'Content-Type': 'application/json' })
                res.end(
                  JSON.stringify({
                    code: 'API_UNAVAILABLE',
                    message:
                      'Backend is not reachable. Start the API (e.g. npm run dev in the api folder) and ensure it matches VITE_API_URL in app/.env.',
                  })
                )
              }
            })
          },
        },
        '/graphql': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/socket.io': {
          target: apiTarget,
          changeOrigin: true,
          ws: true,
        },
      },
    },
  }
})