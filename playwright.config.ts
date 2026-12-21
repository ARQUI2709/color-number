import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';

// Cada copia de trabajo puede usar su propio puerto.
const puerto = process.env['PUERTO'] ?? '4173';
const url = `http://localhost:${puerto}/color-number/`;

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
    baseURL: url,
    // Usa el Chrome instalado: no hay que descargar otro navegador.
    channel: 'chrome',
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  },
  projects,
  webServer: {
    command: `pnpm build && pnpm preview --port ${puerto} --strictPort`,
    url,
    reuseExistingServer: false,
  },
});
