import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const E2E_CONFIG = join(__dirname, 'fixtures', 'e2e-config.json');

const E2E_SERVER_PORT = 3011;
const E2E_WEB_PORT = 5183;

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${E2E_WEB_PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: `npx --prefix ${__dirname}/../server tsx src/index.ts`,
      cwd: `${__dirname}/../server`,
      port: E2E_SERVER_PORT,
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        TRELLIS_DASHBOARD_CONFIG: E2E_CONFIG,
        PORT: String(E2E_SERVER_PORT),
      },
    },
    {
      command: `npx vite --port ${E2E_WEB_PORT}`,
      cwd: `${__dirname}/../web`,
      port: E2E_WEB_PORT,
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        TRELLIS_DASHBOARD_API: `http://localhost:${E2E_SERVER_PORT}`,
      },
    },
  ],
});
