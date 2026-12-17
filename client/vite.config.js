import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The browser calls /api on the same origin; Vite forwards it to the Express
    // server. This keeps the login cookie first-party and avoids CORS in development.
    proxy: {
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:5050',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.js'],
    css: false,
  },
});
