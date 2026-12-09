import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'frontend',
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || 'https://hexanova-production.up.railway.app',
        changeOrigin: true,
        cookieDomainRewrite: '',
        configure(proxy) {
          proxy.on('proxyRes', (response, request) => {
            // The browser talks to local HTTP, while Railway uses HTTPS cookies.
            if (!request.socket.encrypted && response.headers['set-cookie']) {
              response.headers['set-cookie'] = response.headers['set-cookie'].map((cookie) => cookie.replace(/;\s*Secure\b/gi, ''));
            }
          });
        },
      },
    },
  },
  build: { outDir: '../dist', emptyOutDir: true },
});
