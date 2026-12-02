/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vitest runs in a time zone behind UTC, so a date read as UTC midnight shows up as the day before.
if (process.env.VITEST) process.env.TZ = 'America/Los_Angeles';

// The backend is reached on 127.0.0.1, never "localhost", which Node can turn into the IPv6 ::1.
const apiPort = process.env.ACCOUNTABLE_API_PORT ?? '8000';
const proxy = { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  // Bundle every library when the dev server starts, so the first visit to a screen never has
  // Vite discover a new one, re-bundle and reload the page.
  optimizeDeps: {
    include: [
      'react',
      'react-dom/client',
      'react-router',
      '@tanstack/react-query',
      '@tanstack/react-table',
      'recharts',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
      '@tanstack/react-virtual',
      'react-hook-form',
      'zod',
      '@hookform/resolvers/zod',
      'radix-ui',
      'cmdk',
      'sonner',
      'date-fns',
      'lucide-react',
    ],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // A test left as .only would quietly skip the rest: fail instead.
    allowOnly: false,
    // Each test starts with the real globals, such as fetch, whatever the one before stubbed.
    unstubGlobals: true,
    css: { modules: { classNameStrategy: 'non-scoped' } },
    // Measured when run with --coverage, as npm test does.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // main.tsx only mounts the app, and schema.d.ts holds generated types with no code.
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/api/schema.d.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
