import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';

const pantallas = {
  'iphone-vertical': { width: 390, height: 844 },
  'iphone-horizontal': { width: 844, height: 390 },
  ipad: { width: 820, height: 1180 },
};

const projects: PlaywrightTestConfig['projects'] = Object.entries(pantallas).map(
  ([name, viewport]) => ({ name, use: { viewport } }),
);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  use: {
    baseURL: 'http://localhost:4173/color-number/',
    // Usa el Chrome instalado: no hay que descargar otro navegador.
    channel: 'chrome',
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  },
  projects,
  webServer: {
    command: 'pnpm build && pnpm preview --port 4173 --strictPort',
    url: 'http://localhost:4173/color-number/',
    reuseExistingServer: false,
  },
});
