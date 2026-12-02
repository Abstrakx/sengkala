import { defineConfig } from 'vitest/config';
import path from 'path';

const alias = { '@': path.resolve(__dirname, './src') };

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Dua project: `node` untuk scanner/missions, `jsdom` hanya untuk tests/ruwatan
// (iframe + komponen UI butuh DOM). Test lain tetap di Node agar cepat.
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/**/*.test.{ts,tsx}'],
          exclude: ['tests/ruwatan/**', '**/node_modules/**'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'ruwatan-jsdom',
          environment: 'jsdom',
          include: ['tests/ruwatan/**/*.test.{ts,tsx}'],
        },
      },
    ],
  },
});
