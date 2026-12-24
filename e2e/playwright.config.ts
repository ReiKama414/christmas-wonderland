import { defineConfig, devices } from '@playwright/test';

// A hermetic server (own data dir + admin token) so tests never touch real data.
const PORT = Number(process.env.E2E_PORT ?? 8788);
export const ADMIN = 'e2e-admin-token';

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'report' }]],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } },
  webServer: {
    command: 'pnpm --filter @cw/server start',
    url: `http://localhost:${PORT}/api/time`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { PORT: String(PORT), DATA_DIR: '.data-e2e', ADMIN_TOKEN: ADMIN, ADMIN_IPS: '', PUBLIC_BASE_URL: `http://localhost:${PORT}` },
  },
  projects: [
    { name: 'desktop-1920', use: { viewport: { width: 1920, height: 1080 } } },
    { name: 'mobile-390', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
});
