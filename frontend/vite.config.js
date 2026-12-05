import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const accessLog = {
  name: 'skillbridge-access-log',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const started = performance.now();
      const path = request.url.split('?', 1)[0];
      response.once('finish', () => {
        const elapsed = Math.round(performance.now() - started);
        console.info(`[frontend] ${request.method} ${path} ${response.statusCode} ${elapsed}ms`);
      });
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), accessLog],
  test: { include: ["tests/unit/**/*.test.jsx"] },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.GATEWAY_URL || 'http://localhost:8080',
        changeOrigin: false,
      },
      '/socket.io': {
        target: process.env.GATEWAY_URL || 'http://localhost:8080',
        ws: true,
      },
    },
  },
});
