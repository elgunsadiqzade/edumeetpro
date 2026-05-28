import { defineConfig, loadEnv, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(async ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendUrl = (env.VITE_BACKEND_URL || env.BACKEND_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
  const isHttpsDev = process.env.npm_lifecycle_event === 'dev:https' || env.VITE_HTTPS === 'true';
  const plugins: PluginOption[] = [react()];

  if (isHttpsDev) {
    try {
      const basicSsl = (await import('@vitejs/plugin-basic-ssl')).default;
      plugins.push(basicSsl());
    } catch {
      console.warn('\n[HTTPS] @vitejs/plugin-basic-ssl tapilmadi. Bu komandalari yazin:');
      console.warn('  npm run fix:npm-registry');
      console.warn('  npm run fix:https-deps');
      console.warn('  npm run dev:https\n');
      console.warn('Plugin yoxdursa dev server HTTP kimi acilacaq; telefon kamerasi ucun HTTPS lazimdir.\n');
    }
  }

  return {
    plugins,
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: backendUrl, changeOrigin: true, secure: false, proxyTimeout: 60000, timeout: 60000 },
        '/uploads': { target: backendUrl, changeOrigin: true, secure: false, proxyTimeout: 60000, timeout: 60000 },
        '/socket.io': { target: backendUrl, changeOrigin: true, secure: false, ws: true, proxyTimeout: 60000, timeout: 60000 }
      }
    },
    preview: { host: '0.0.0.0', port: 5173 }
  };
});
