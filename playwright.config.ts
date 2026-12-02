import { defineConfig } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

// The end-to-end tests use a database of their own in the system temp folder, and their own
// ports, so they never touch your data and can run while `npm run dev` is running.
// The runner sets the path once; the workers it starts inherit it.
if (!process.env.ACCOUNTABLE_E2E_DB) {
  process.env.ACCOUNTABLE_E2E_DB = path.join(os.tmpdir(), `accountable-e2e-${process.pid}-${Date.now()}.db`);
}
const db = process.env.ACCOUNTABLE_E2E_DB;

export const API_PORT = 8001;
export const WEB_PORT = 5174;

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  // A test left as .only would quietly skip the rest: fail instead.
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // On GitHub Actions (CI is set) there's an HTML report too, with the trace and screenshot of each
  // failed test, which .github/workflows/ci.yml uploads when the run fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  outputDir: 'test-results/playwright',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1520, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: `uv run uvicorn accountable.app:app --host 127.0.0.1 --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env: { ACCOUNTABLE_DB: db },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      // --bypass-lock: Vite otherwise refuses to start while `npm run dev` runs its own server for this project.
      command: `npm run dev --workspace frontend -- --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      env: { ACCOUNTABLE_API_PORT: String(API_PORT) },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
