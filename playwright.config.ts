import { defineConfig, devices } from '@playwright/test';

// E2E_PORT lets several checkouts run their end-to-end tests at once without one
// reusing another's preview server.
const port = Number(process.env.E2E_PORT ?? 4173);

// End-to-end tests run against the production build (`npm run test:e2e` builds it
// first), served by `vite preview` under the same base path as GitHub Pages.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${port}/cabbagemeet/`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 17'] } },
    { name: 'android', use: { ...devices['Pixel 10'] } },
  ],
  webServer: {
    command: `vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/cabbagemeet/`,
    reuseExistingServer: !process.env.CI,
  },
});
