import { defineConfig, devices } from '@playwright/test';

/*
 * Browser proof for the live contract demos (openspec:
 * add-live-contract-demos). Runs against the static export, so build first:
 *   npm run build && npm run e2e
 */
const PORT = Number(process.env.PORT ?? 4317);

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'node e2e/static-server.mjs',
    url: `http://localhost:${PORT}/demos/`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
  },
});
