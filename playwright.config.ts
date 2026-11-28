import { defineConfig } from '@playwright/test';

const audio = process.env.FORMA_E2E_AUDIO === '1';
const dev = process.env.FORMA_E2E_DEV === '1';
const port = dev ? 4193 : 4192;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: [
    ...(audio ? [{
      command: 'npm run api',
      url: 'http://127.0.0.1:8877/api/v1/health',
      env: { FORMA_API_PORT: '8877', FORMA_API_HOST: '127.0.0.1' },
    }] : []),
    {
      command: `npm run ${dev ? 'dev' : 'preview'} -- --port ${port} --strictPort`,
      url: baseURL,
      env: audio ? { FORMA_API_PROXY: 'http://127.0.0.1:8877' } : {},
      reuseExistingServer: !process.env.CI && !audio,
    },
  ],
});
