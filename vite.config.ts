import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// Solo al compilar: en desarrollo, Vite inyecta estilos que esta politica bloquea.
const politicaContenido = {
  name: 'politica-contenido',
  apply: 'build' as const,
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; img-src 'self' blob: data:",
      },
      injectTo: 'head-prepend' as const,
    },
  ],
};

const pwa = VitePWA({
  // La version nueva espera hasta que la app la pida (src/pwa.ts).
  registerType: 'prompt',
  injectRegister: false,
  includeManifestIcons: false,
  manifest: {
    name: 'color-number',
    short_name: 'color-number',
    description: 'Colorear por números para aprender a reconocerlos',
    lang: 'es',
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#cfe9ff',
    theme_color: '#cfe9ff',
    icons: [
      { src: 'iconos/icono-180.png', sizes: '180x180', type: 'image/png' },
      { src: 'iconos/icono-512.png', sizes: '512x512', type: 'image/png' },
    ],
  },
  workbox: {
    // Todo lo publicado: sin conexion no puede faltar nada.
    globPatterns: ['**/*'],
    // El origen github.io es compartido: nombre propio y ninguna limpieza de otros caches.
    cacheId: 'color-number',
    cleanupOutdatedCaches: false,
  },
});

export default defineConfig({
  base: '/color-number/',
  plugins: [politicaContenido, pwa],
  test: { include: ['tests/**/*.test.ts'] },
});
