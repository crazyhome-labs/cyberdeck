import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'test/visual',
  use: { channel: 'chrome', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npx --yes http-server -s -p 4173 .', port: 4173, reuseExistingServer: true },
});
