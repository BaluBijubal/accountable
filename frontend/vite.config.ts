/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Vitest runs in a time zone behind UTC, so a date read as UTC midnight shows up as the day before.
if (process.env.VITEST) process.env.TZ = 'America/Los_Angeles';

// The backend is reached on 127.0.0.1, never "localhost", which Node can turn into the IPv6 ::1.
const apiPort = process.env.ACCOUNTABLE_API_PORT ?? '8000';
const proxy = { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } };

/**
 * The stand-in sign-in checks no password, so it must never reach the built app (concern 26). It
 * sits inside `import.meta.env.DEV`, which the build leaves out; this fails any build that still
 * holds the key it keeps the session under, so a slip can't go unnoticed, on Render included.
 */
function noStandInInTheBuild(): Plugin {
  const marker = 'accountable-local-session';
  return {
    name: 'accountable:no-stand-in-in-the-build',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        const text = file.type === 'chunk' ? file.code : new TextDecoder().decode(toBytes(file.source));
        if (text.includes(marker)) this.error(`${file.fileName} holds the stand-in sign-in (${marker}).`);
      }
    },
  };
}

const toBytes = (source: string | Uint8Array) =>
  typeof source === 'string' ? new TextEncoder().encode(source) : source;

export default defineConfig({
  plugins: [react(), noStandInInTheBuild()],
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
      '@supabase/supabase-js',
    ],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // A test left as .only would quietly skip the rest: fail instead.
    allowOnly: false,
    // Every test must take under a second here, since CI's machine is much slower. CI gets 5 seconds.
    testTimeout: process.env.CI ? 5_000 : 1_000,
    // Under a third of the cores: with more workers, jsdom and coverage crowd each other out. On 20
    // cores, many of them slow, with other programs open: 10 workers took 63s and the slowest test
    // 1,360ms; 6 workers took 59s and the slowest test 557ms.
    maxWorkers: '30%',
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
