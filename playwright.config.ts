import { defineConfig, devices } from '@playwright/test'

const PORT = 4320

/** Runs against the built site, served with the headers Vercel sends. Run `npm run build` first. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  // Full Chromium, because the smaller headless one shows Display P3 canvases in the wrong colors.
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'chromium' },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    port: PORT,
  },
})
