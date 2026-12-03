import { defineConfig } from 'vite';

// En desarrollo, las llamadas a /v1 van a la API local (npm run dev en la raíz).
export default defineConfig({
  server: {
    port: 5173,
    proxy: { '/v1': 'http://localhost:3000' },
  },
  build: { target: 'es2022' },
});
