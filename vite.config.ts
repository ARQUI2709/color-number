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

export default defineConfig({
  base: '/color-number/',
  plugins: [politicaContenido],
  test: { include: ['tests/**/*.test.ts'] },
});
