import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Dev/build: import TS sources as ESM (dist is CommonJS and breaks named exports in Vite dev).
    alias: {
      '@fpa/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    // Fail loudly instead of silently using 5174+ while README still says 5173.
    strictPort: true,
  },
});
