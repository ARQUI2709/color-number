import type { Page } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import type * as Celebracion from '../../src/interfaz/celebracion';
import type * as Galeria from '../../src/interfaz/galeria';
import type * as Sonido from '../../src/interfaz/sonido';

declare global {
  interface Window {
    modulos: typeof Celebracion & typeof Galeria & typeof Sonido;
  }
}

const ENTRADA = `
  import '/src/interfaz/estilos.css';
  import { mantenerVertical } from '/src/interfaz/orientacion.ts';
  import * as celebracion from '/src/interfaz/celebracion.ts';
  import * as galeria from '/src/interfaz/galeria.ts';
  import * as sonido from '/src/interfaz/sonido.ts';
  mantenerVertical(document.querySelector('#app'));
  window.modulos = { ...celebracion, ...galeria, ...sonido };`;

/** La misma politica de contenido de la app publicada. */
const PAGINA = `<!doctype html><html lang="es"><head><meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' blob: data:" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <link rel="stylesheet" href="banco.css" /></head>
  <body><main id="app"></main><script type="module" src="banco.js"></script></body></html>`;

let compilado: Promise<{ js: string; css: string }> | undefined;

async function compilar(): Promise<{ js: string; css: string }> {
  const resultado = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      {
        name: 'entrada-banco',
        enforce: 'pre',
        resolveId: (id) => (id === 'banco' ? '\0banco' : undefined),
        load: (id) => (id === '\0banco' ? ENTRADA : undefined),
      },
    ],
    build: { write: false, copyPublicDir: false, rollupOptions: { input: 'banco' } },
  });
  const { output } = (
    Array.isArray(resultado) ? resultado[0] : resultado
  ) as Rolldown.RolldownOutput;
  const css = output.find((o) => o.type === 'asset' && o.fileName.endsWith('.css'));
  const js = output.find((o) => o.type === 'chunk');
  return {
    js: js?.type === 'chunk' ? js.code : '',
    css: css?.type === 'asset' ? String(css.source) : '',
  };
}

/** Abre una pagina con las piezas de la interfaz sueltas, sin pasar por main.ts. */
export async function abrirBanco(page: Page): Promise<void> {
  const { js, css } = await (compilado ??= compilar());
  await page.route('**/banco/**', (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    if (pathname.endsWith('.js')) return ruta.fulfill({ contentType: 'text/javascript', body: js });
    if (pathname.endsWith('.css')) return ruta.fulfill({ contentType: 'text/css', body: css });
    return ruta.fulfill({ contentType: 'text/html', body: PAGINA });
  });
  await page.goto('banco/');
  await page.waitForFunction(() => 'modulos' in window);
}
