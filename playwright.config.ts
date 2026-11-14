import { defineConfig, devices } from '@playwright/test';

// Browser tests of a release, at the two widths the site promises: a 375 wide phone and a 1440 wide desktop, each with
// accessibility checks (axe). They run against the production build through scripts/e2e-server.mjs (fake hub, test
// payment adapter, fake email and texts). CI runs them after the node smoke; a test that passes only on retry counts
// as a failure, so there are no retries.
const PORT = Number(process.env.PORT ?? 3102);
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'phone-375', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: false, hasTouch: true } },
    { name: 'desktop-1440', testIgnore: /phone-panels/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }
  ],
  webServer: { command: 'node --experimental-strip-types --no-warnings scripts/e2e-server.mjs', url: `http://127.0.0.1:${PORT}/api/health`, reuseExistingServer: false, timeout: 90_000, stdout: 'pipe', stderr: 'pipe' }
});
