import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'frontend/tests',
  testMatch: '**/*.spec.js',
  use: {
    baseURL: process.env.SKILLBRIDGE_URL || 'http://localhost:5173',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  },
  outputDir: 'test-results',
  reporter: 'list',
});
