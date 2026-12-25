// Browser tests: build with the local relay first, then `npm run e2e`.
//   NEXT_PUBLIC_FTC_EVENTS_PROXY=http://localhost:8787 npm run build:gh
//   npm run e2e
// They use the demo event and the local relay only, so they need no API keys
// and don't depend on FTCScout, FTC Events or YouTube being up.
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  workers: 2,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173/pulsedash/',
    viewport: { width: 1600, height: 900 },
    timezoneId: 'America/Chicago',
    locale: 'en-US',
    trace: 'off',
    // A preinstalled Chromium (set PW_CHROMIUM) instead of Playwright's own download.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: [
    { command: 'node e2e/serve.mjs', url: 'http://localhost:4173/pulsedash/', reuseExistingServer: !process.env.CI },
    { command: 'node proxy/server.mjs', url: 'http://localhost:8787/remote/abcdef123456', env: { PORT: '8787' }, reuseExistingServer: !process.env.CI },
  ],
})
