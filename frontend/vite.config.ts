import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const targetUrl = env.VITE_API_PROXY_TARGET || env.VITE_API_BASE_URL || 'http://localhost:8080';
  const portal = process.env.VITE_PORTAL || env.VITE_PORTAL || 'unified';
  const defaultPortByPortal: Record<string, number> = {
    unified: 5173,
    citizen: 5173,
    hospital: 5174,
    admin: 5175,
  };
  const devPort = Number(env.VITE_DEV_PORT) || defaultPortByPortal[portal] || 5173;
  const outDir = portal === 'unified' ? 'dist' : `dist-${portal}`;

  return {
    plugins: [
      react(),
      tailwindcss()
    ],
    build: {
      outDir,
    },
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
