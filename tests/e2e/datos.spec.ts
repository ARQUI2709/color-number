import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { dino } from '../ayudas';

type Modulos = typeof import('./modulosDatos');
declare global {
  interface Window {
    datos: Modulos;
    fallarEscritura: boolean;
    recargada: boolean;
  }
}

const BASE = '/color-number/';
const TIPOS: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const dibujo = dino();
const propio = { ...dibujo, id: 'propio-1' };

let modulos: string;
let servidor: Server | undefined;
let origen: string;
/** Se agrega a sw.js para simular una publicacion nueva. */
let publicacion: string;

test.skip(({ viewport }) => viewport?.width !== 390, 'No depende de la pantalla');

test.beforeAll(async () => {
  const salida = (await build({
    configFile: false,
    logLevel: 'error',
    base: BASE,
    define: { 'import.meta.env.PROD': 'true' },
    build: {
      write: false,
      copyPublicDir: false,
      lib: { entry: 'tests/e2e/modulosDatos.ts', formats: ['es'] },
    },
  })) as Rollup.RollupOutput[];
  modulos = salida[0]!.output[0].code;
});

// Servidor propio: permite publicar otra version y quedarse sin red de verdad.
test.beforeEach(async () => {
  publicacion = '';
  const nuevo = createServer((peticion, respuesta) => {
    const ruta = new URL(peticion.url!, 'http://localhost').pathname.slice(BASE.length);
    const enviar = (tipo: string, cuerpo: string | Buffer) => {
      respuesta.setHeader('Content-Type', tipo);
      respuesta.end(cuerpo);
    };
    if (ruta === 'prueba.html') return enviar('text/html', '<!doctype html>');
    if (ruta === 'prueba.js') return enviar('text/javascript', modulos);
    const archivo = ruta || 'index.html';
    try {
      const contenido = readFileSync(`dist/${archivo}`);
      enviar(
        TIPOS[extname(archivo)] ?? 'application/octet-stream',
        archivo === 'sw.js' ? contenido.toString() + publicacion : contenido,
      );
    } catch {
      respuesta.writeHead(404).end();
    }
  });
  await new Promise<void>((listo) => nuevo.listen(0, 'localhost', listo));
  servidor = nuevo;
  origen = `http://localhost:${(nuevo.address() as AddressInfo).port}`;
});

function apagar(): Promise<void> {
  return new Promise((listo) => {
    // No existe si la prueba se omitio.
    if (!servidor) return listo();
    servidor.close(() => listo());
    servidor.closeAllConnections();
  });
}

test.afterEach(apagar);

async function cargarModulos(page: Page): Promise<void> {
  await page.evaluate(async (ruta) => {
    window.datos = (await import(ruta)) as Modulos;
  }, `${BASE}prueba.js`);
}

/** Pagina vacia, para que la app no escriba en la misma base. */
async function abrir(page: Page): Promise<void> {
  await page.goto(`${origen}${BASE}prueba.html`);
  await cargarModulos(page);
}

test.describe('IndexedDB', () => {
  test('el progreso y los ajustes sobreviven a recargar', async ({ page }) => {
    await abrir(page);
    expect(await page.evaluate((d) => window.datos.leerProgreso(d), dibujo)).toBeNull();
    expect(await page.evaluate(() => window.datos.leerAjustes())).toEqual({
      sonido: true,
      tema: 'cielo',
    });
    await page.evaluate(async (d) => {
      const estado = window.datos.crearEstado(d);
      estado.pintadas[5] = 1;
      await window.datos.guardarProgreso(estado);
      // Seguidos y sin esperar: ninguno pisa al otro.
      await Promise.all([
        window.datos.guardarAjustes({ sonido: false }),
        window.datos.guardarAjustes({ tema: 'selva' }),
      ]);
    }, dibujo);

    await abrir(page);
    const leido = await page.evaluate(async (d) => {
      const progreso = await window.datos.leerProgreso(d);
      return {
        pintadas: [...progreso!.pintadas],
        completado: progreso!.completado,
        ajustes: await window.datos.leerAjustes(),
        bases: (await indexedDB.databases()).map(({ name }) => name),
        hay: window.datos.hayAlmacenamiento(),
      };
    }, dibujo);
    expect(leido.pintadas.flatMap((p, i) => (p ? [i] : []))).toEqual([5]);
    expect(leido).toMatchObject({
      completado: false,
      ajustes: { sonido: false, tema: 'selva' },
      bases: ['color-number-db'],
      hay: true,
    });
  });

  test('ignora el progreso de otra version o tamano, sin borrar el resto', async ({ page }) => {
    await abrir(page);
    const resultado = await page.evaluate(async (d) => {
      const { crearEstado, guardarProgreso, leerProgreso, leerTodoProgreso } = window.datos;
      await guardarProgreso(crearEstado(d));
      await guardarProgreso(crearEstado({ ...d, id: 'otro' }));
      return {
        misma: (await leerProgreso(d)) !== null,
        version: await leerProgreso({ ...d, version: 2 }),
        tamano: await leerProgreso({ ...d, alto: 11, filas: d.filas.slice(1) }),
        todos: [...(await leerTodoProgreso()).keys()].sort(),
      };
    }, dibujo);
    expect(resultado).toEqual({
      misma: true,
      version: null,
      tamano: null,
      todos: ['dino-verde', 'otro'],
    });
  });

  test('guardados seguidos: queda el ultimo, con la copia del momento', async ({ page }) => {
    await abrir(page);
    await page.evaluate(async (d) => {
      const estado = window.datos.crearEstado(d);
      const guardados = [];
      for (let i = 0; i < 50; i++) {
        estado.pintadas[i] = 1;
        guardados.push(window.datos.guardarProgreso(estado));
      }
      // Pintado despues de guardar: no debe colarse.
      estado.pintadas[100] = 1;
      await Promise.all(guardados);
    }, dibujo);
    await abrir(page);
    const pintadas = await page.evaluate(
      async (d) => [...(await window.datos.leerProgreso(d))!.pintadas],
      dibujo,
    );
    expect(pintadas.reduce((a, b) => a + b)).toBe(50);
    expect(pintadas[100]).toBe(0);
  });

  test('borra un progreso o todos', async ({ page }) => {
    await abrir(page);
    const quedan = await page.evaluate(async (d) => {
      const { datos } = window;
      for (const id of ['a', 'b', 'c']) {
        await datos.guardarProgreso(datos.crearEstado({ ...d, id }));
      }
      await datos.borrarProgreso('b');
      const uno = [...(await datos.leerTodoProgreso()).keys()];
      await datos.borrarTodoProgreso();
      return { uno, todos: (await datos.leerTodoProgreso()).size };
    }, dibujo);
    expect(quedan).toEqual({ uno: ['a', 'c'], todos: 0 });
  });

  test('propios: del mas nuevo al mas viejo, y se borran con su progreso', async ({ page }) => {
    await abrir(page);
    const resultado = await page.evaluate(async (d) => {
      const { datos } = window;
      for (const id of ['propio-1', 'propio-2']) {
        await datos.guardarPropio({ ...d, id });
        await datos.guardarProgreso(datos.crearEstado({ ...d, id }));
        await new Promise((listo) => setTimeout(listo, 5));
      }
      const antes = (await datos.listarPropios()).map(({ id }) => id);
      await datos.borrarPropio('propio-2');
      const errores = [];
      for (const malo of [d, { ...d, id: 'propio-3', filas: [] }]) {
        errores.push(await datos.guardarPropio(malo).catch((error: Error) => error.message));
      }
      return {
        antes,
        despues: (await datos.listarPropios()).map(({ id }) => id),
        progreso: [...(await datos.leerTodoProgreso()).keys()],
        errores,
      };
    }, dibujo);
    expect(resultado).toEqual({
      antes: ['propio-2', 'propio-1'],
      despues: ['propio-1'],
      progreso: ['propio-1'],
      errores: [expect.stringContaining('propio-'), expect.stringContaining('0 filas')],
    });
  });

  test('si la base no abre, se juega en memoria', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('Bloqueada', 'SecurityError');
      };
    });
    await abrir(page);
    const resultado = await page.evaluate(async (d) => {
      const { datos } = window;
      const estado = datos.crearEstado(d);
      estado.pintadas[7] = 1;
      await datos.guardarProgreso(estado);
      await datos.guardarAjustes({ sonido: false });
      const leido = await datos.leerProgreso(d);
      // Pintar sobre lo leido no debe cambiar la copia guardada.
      leido!.pintadas[8] = 1;
      const otra = [...(await datos.leerProgreso(d))!.pintadas].flatMap((p, i) => (p ? [i] : []));
      const fallos = await Promise.allSettled([
        datos.guardarPropio({ ...d, id: 'propio-1' }),
        datos.exportarRespaldo(),
      ]);
      const propios = await datos.listarPropios();
      await datos.borrarTodoProgreso();
      return {
        otra,
        ajustes: await datos.leerAjustes(),
        fallos: fallos.map(({ status }) => status),
        propios,
        borrado: await datos.leerProgreso(d),
        hay: datos.hayAlmacenamiento(),
      };
    }, dibujo);
    expect(resultado).toEqual({
      otra: [7],
      ajustes: { sonido: false, tema: 'cielo' },
      fallos: ['rejected', 'rejected'],
      propios: [],
      borrado: null,
      hay: false,
    });
  });

  test('si se llena, sigue en memoria y se guarda al haber espacio', async ({ page }) => {
    const errores: string[] = [];
    page.on('pageerror', (error) => errores.push(error.message));
    await page.addInitScript(() => {
      const { put } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.put = function (...argumentos) {
        if (window.fallarEscritura) throw new DOMException('Lleno', 'QuotaExceededError');
        return put.apply(this, argumentos);
      };
    });
    await abrir(page);
    const resultado = await page.evaluate(async (d) => {
      const { datos } = window;
      window.fallarEscritura = true;
      await datos.guardarProgreso(datos.crearEstado(d));
      const lleno = {
        hay: datos.hayAlmacenamiento(),
        leido: (await datos.leerProgreso(d)) !== null,
        propio: await datos.guardarPropio({ ...d, id: 'propio-1' }).catch((e: Error) => e.name),
      };
      window.fallarEscritura = false;
      await datos.guardarAjustes({ sonido: false });
      return { lleno, hay: datos.hayAlmacenamiento() };
    }, dibujo);
    expect(resultado).toEqual({
      lleno: { hay: false, leido: true, propio: 'QuotaExceededError' },
      hay: true,
    });
    await abrir(page);
    expect(await page.evaluate((d) => window.datos.leerProgreso(d), dibujo)).not.toBeNull();
    expect(errores).toEqual([]);
  });

  test('se recupera si el sistema cierra la conexion', async ({ page }) => {
    await page.addInitScript(() => {
      const { transaction } = IDBDatabase.prototype;
      let usos = 0;
      IDBDatabase.prototype.transaction = function (...argumentos) {
        // Como iOS al volver de segundo plano: la conexion abierta deja de servir.
        if (++usos === 2) this.close();
        return transaction.apply(this, argumentos);
      };
    });
    await abrir(page);
    const hay = await page.evaluate(async (d) => {
      const { datos } = window;
      await datos.guardarAjustes({ sonido: false });
      await datos.guardarProgreso(datos.crearEstado(d));
      return datos.hayAlmacenamiento();
    }, dibujo);
    expect(hay).toBe(true);
    await abrir(page);
    expect(await page.evaluate((d) => window.datos.leerProgreso(d), dibujo)).not.toBeNull();
  });
});

test.describe('respaldo', () => {
  /** Crea dos dibujos propios con progreso y devuelve el texto del respaldo. */
  async function exportar(page: Page): Promise<string> {
    return page.evaluate(async (d) => {
      const { datos } = window;
      for (const id of ['propio-1', 'propio-2']) {
        await datos.guardarPropio({ ...d, id });
        await new Promise((listo) => setTimeout(listo, 5));
      }
      const estado = datos.crearEstado({ ...d, id: 'propio-1' });
      estado.pintadas.fill(1, 0, 20);
      await datos.guardarProgreso(estado);
      await datos.guardarAjustes({ sonido: false });
      return (await datos.exportarRespaldo()).text();
    }, dibujo);
  }

  const contenido = (page: Page) =>
    page.evaluate(async () => {
      const { datos } = window;
      const progreso = [...(await datos.leerTodoProgreso()).values()];
      return {
        propios: (await datos.listarPropios()).map(({ id }) => id),
        progreso: progreso.map((p) => [p.dibujoId, p.pintadas.reduce((a, b) => a + b, 0)]),
        ajustes: await datos.leerAjustes(),
      };
    });

  test('restaura en un dispositivo vacio', async ({ page, browser }) => {
    await abrir(page);
    const texto = await exportar(page);
    const original = await contenido(page);

    const contexto = await browser.newContext();
    const nueva = await contexto.newPage();
    await abrir(nueva);
    const resumen = await nueva.evaluate(async (t) => {
      const { datos } = window;
      return datos.importarRespaldo(await datos.leerRespaldo(new Blob([t])));
    }, texto);
    expect(resumen).toEqual({ dibujosConProgreso: 1, dibujosPropios: 2 });
    await abrir(nueva);
    expect(await contenido(nueva)).toEqual(original);
    expect(original.propios).toEqual(['propio-2', 'propio-1']);
    await contexto.close();
  });

  test('combina: conserva lo demas y el mayor avance', async ({ page }) => {
    await abrir(page);
    const texto = await exportar(page);
    await page.evaluate(
      async ({ t, d, p }) => {
        const { datos } = window;
        const avanzado = datos.crearEstado(p);
        avanzado.pintadas.fill(1, 0, 30);
        await datos.guardarProgreso(avanzado);
        await datos.guardarProgreso(datos.crearEstado(d));
        await datos.borrarPropio('propio-2');
        await datos.guardarPropio({ ...d, id: 'propio-3' });
        await datos.importarRespaldo(await datos.leerRespaldo(new Blob([t])));
      },
      { t: texto, d: dibujo, p: propio },
    );
    const final = await contenido(page);
    expect(final.propios.sort()).toEqual(['propio-1', 'propio-2', 'propio-3']);
    expect(final.progreso).toEqual([
      ['dino-verde', 0],
      ['propio-1', 30],
    ]);
  });

  test('un archivo danado o una falla a mitad no cambian nada', async ({ page }) => {
    await page.addInitScript(() => {
      const { put } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.put = function (...argumentos) {
        // Falla en el ultimo almacen, con los demas ya escritos.
        if (window.fallarEscritura && this.name === 'progreso') {
          throw new DOMException('Lleno', 'QuotaExceededError');
        }
        return put.apply(this, argumentos);
      };
    });
    await abrir(page);
    const texto = await exportar(page);
    await page.evaluate(async () => {
      await window.datos.borrarPropio('propio-1');
      await window.datos.guardarAjustes({ sonido: true });
    });
    const antes = await contenido(page);
    const errores = await page.evaluate(async (t) => {
      const { datos } = window;
      const danado = await datos
        .leerRespaldo(new Blob([t.slice(1)]))
        .catch((e: Error) => e.message);
      const respaldo = await datos.leerRespaldo(new Blob([t]));
      window.fallarEscritura = true;
      const lleno = await datos.importarRespaldo(respaldo).catch((e: Error) => e.name);
      return { danado, lleno };
    }, texto);
    expect(errores).toEqual({
      danado: 'El archivo está dañado o no es un respaldo.',
      lleno: 'QuotaExceededError',
    });
    await abrir(page);
    expect(await contenido(page)).toEqual(antes);
  });
});

test.describe('PWA', () => {
  /** Abre la app publicada, registra el service worker y espera a que termine la precarga. */
  async function instalar(page: Page): Promise<void> {
    await page.goto(origen + BASE);
    await cargarModulos(page);
    await page.evaluate(async () => {
      window.datos.registrarPwa();
      await navigator.serviceWorker.ready;
    });
  }

  /** Publica otra version y espera a que quede descargada; la primera llamada solo la busca. */
  async function publicar(page: Page): Promise<void> {
    publicacion = '\n// version nueva';
    await page.evaluate(async () => {
      window.recargada = false;
      window.datos.aplicarActualizacion();
      const registro = (await navigator.serviceWorker.getRegistration())!;
      while (!registro.waiting) await new Promise((listo) => setTimeout(listo, 20));
    });
  }

  test('abre y carga todo sin conexion, sin peticiones externas', async ({ page, context }) => {
    const externas: string[] = [];
    context.on('request', (peticion) => {
      if (!peticion.url().startsWith(origen + BASE)) externas.push(peticion.url());
    });
    const errores: string[] = [];
    page.on('pageerror', (error) => errores.push(error.message));
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    await instalar(page);
    await apagar();
    await page.reload();
    await expect(page.locator('#app > *').first()).toBeVisible();

    const archivos = readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((entrada) => entrada.isFile())
      .map((entrada) => `${entrada.parentPath}/${entrada.name}`.replaceAll('\\', '/').slice(5))
      .filter((ruta) => !/^(sw|workbox-.*)\.js$/.test(ruta));
    const estados = await page.evaluate(
      (rutas) => Promise.all(rutas.map(async (ruta) => [ruta, (await fetch(ruta)).status])),
      archivos,
    );
    expect(archivos).toContain('dibujos/catalogo.json');
    expect(estados).toEqual(archivos.map((ruta) => [ruta, 200]));
    expect(errores).toEqual([]);
    expect(externas).toEqual([]);
  });

  test('la version nueva espera y no toca caches ajenos', async ({ page }) => {
    await instalar(page);
    const ajeno = `otra-precache-v1-${origen}/otra/`;
    await page.evaluate((nombre) => caches.open(nombre), ajeno);
    await page.reload();
    await cargarModulos(page);

    await publicar(page);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.recargada)).toBe(false);

    await page.evaluate(() => window.datos.aplicarActualizacion());
    await page.waitForFunction(() => window.recargada === undefined);
    const final = await page.evaluate(async () => ({
      esperando: (await navigator.serviceWorker.getRegistration())!.waiting,
      caches: await caches.keys(),
    }));
    expect(final.esperando).toBeNull();
    expect(final.caches.sort()).toEqual([`color-number-precache-v2-${origen}${BASE}`, ajeno]);
  });

  test('no recarga si el progreso solo esta en memoria', async ({ page }) => {
    await instalar(page);
    // La primera visita aun no usa el service worker; sin paginas que lo usen, nada espera.
    await page.reload();
    await cargarModulos(page);
    await publicar(page);
    await page.evaluate((d) => {
      const { datos } = window;
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('Lleno', 'QuotaExceededError');
      };
      void datos.guardarProgreso(datos.crearEstado(d));
      datos.aplicarActualizacion();
    }, dibujo);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.recargada)).toBe(false);
  });

  test('el manifiesto es relativo, vertical y con iconos que existen', async ({ page }) => {
    await page.goto(origen + BASE);
    const url = origen + (await page.locator('link[rel=manifest]').getAttribute('href'));
    const manifiesto = await (await page.request.get(url)).json();
    expect(manifiesto).toMatchObject({
      start_url: './',
      scope: './',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#cfe9ff',
      theme_color: '#cfe9ff',
    });
    expect(manifiesto.icons).toHaveLength(2);
    for (const { src } of manifiesto.icons) {
      expect((await page.request.get(new URL(src, url).href)).status()).toBe(200);
    }
  });

  test('reconoce la app instalada en iOS', async ({ page }) => {
    await abrir(page);
    expect(await page.evaluate(() => window.datos.estaInstalada())).toBe(false);
    const enIos = await page.evaluate(() => {
      Object.defineProperty(navigator, 'standalone', { value: true });
      return window.datos.estaInstalada();
    });
    expect(enIos).toBe(true);
  });
});
