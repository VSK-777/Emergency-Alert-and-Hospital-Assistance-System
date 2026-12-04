import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const targetUrl = env.VITE_API_PROXY_TARGET || env.VITE_API_BASE_URL || 'http://localhost:8080';
  const devPort = Number(env.VITE_DEV_PORT) || 5173;

  return {
    plugins: [
      react(),
      tailwindcss()
    ],
    server: {
      port: devPort,
      proxy: {
        '/api': {
          target: targetUrl,
          changeOrigin: true,
          secure: false,
        },
        '/api/v1/emergencies/stream': {
          target: targetUrl,
          changeOrigin: true,
          secure: false,
        }
      }
    }
  };
});
