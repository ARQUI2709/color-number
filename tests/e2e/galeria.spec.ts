import { writeFileSync } from 'node:fs';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { crearEstado } from '../../src/logica/pintar';
import { dino } from '../ayudas';
import { abrirBanco } from './banco';

declare global {
  interface Window {
    elegidos: string[];
    adultos: number;
    fin: boolean;
    notas: number;
  }
}

const TOTAL = 30;
const { numeros } = crearEstado(dino());
const PALETAS = [
  dino().paleta,
  ['#F4888D', '#FFFFFF', '#263238', '#FAE99B', '#B03A5B'],
  ['#3D7BD9', '#BBDEFB', '#102A43', '#FFC107', '#1B4F9C'],
  ['#FFFFFF', '#E3F2FD', '#263238', '#90A4AE', '#CFD8DC'],
];
const dibujos = Array.from({ length: TOTAL }, (_, i) => ({
  ...dino(),
  id: `dibujo-${i}`,
  titulo: `Dibujo ${i}`,
  paleta: PALETAS[i % PALETAS.length]!,
}));

let cdp: CDPSession;
let problemas: string[];

test.beforeEach(async ({ page }) => {
  problemas = [];
  page.on('console', (m) => m.type() === 'error' && problemas.push(m.text()));
  page.on('pageerror', (error) => problemas.push(error.message));
  cdp = await page.context().newCDPSession(page);
});

test.afterEach(() => expect(problemas).toEqual([]));

/** El 6 va a medias, el 3, el 4 y el 11 estan terminados. */
async function abrirGaleria(page: Page, lista = dibujos): Promise<void> {
  await abrirBanco(page);
  await page.evaluate(
    ({ lista, llenas }) => {
      window.elegidos = [];
      window.adultos = 0;
      const progresos = new Map(
        [3, 4, 6, 11].map((n) => {
          const completado = n !== 6;
          const pintadas = Uint8Array.from(llenas, (lleno, i) =>
            lleno && (completado || i < 80) ? 1 : 0,
          );
          const actualizado = '2026-12-01T10:00:00.000Z';
          const dibujoId = `dibujo-${n}`;
          return [dibujoId, { dibujoId, version: 1, pintadas, completado, actualizado }];
        }),
      );
      window.modulos.mostrarGaleria(document.querySelector('#app')!, {
        dibujos: lista,
        progresos,
        alElegir: (dibujo) => window.elegidos.push(dibujo.id),
        alAbrirAdultos: () => window.adultos++,
      });
    },
    { lista, llenas: [...numeros].map((n) => n > 0) },
  );
}

const adultos = (page: Page) => page.getByLabel('Zona de adultos');
const vecesAdultos = (page: Page) => page.evaluate(() => window.adultos);
const recorrido = (page: Page) => page.locator('.galeria-lista').evaluate((e) => e.scrollTop);

async function capturar(ruta: string): Promise<void> {
  const { data } = await cdp.send('Page.captureScreenshot');
  writeFileSync(ruta, data, 'base64');
}

async function deslizar(desde: [number, number], hasta: [number, number]): Promise<void> {
  const punto = (parte: number) => ({
    x: desde[0] + (hasta[0] - desde[0]) * parte,
    y: desde[1] + (hasta[1] - desde[1]) * parte,
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [punto(0)] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [punto(i / 10)] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('la galeria empieza por el dibujo en curso y marca los terminados', async ({ page }, info) => {
  await abrirGaleria(page);
  const tarjetas = page.locator('.tarjeta');
  await expect(tarjetas).toHaveCount(TOTAL);
  await expect(tarjetas.nth(0)).toHaveAttribute('aria-label', 'Dibujo 6');
  await expect(tarjetas.nth(1)).toHaveAttribute('aria-label', 'Dibujo 0');
  await expect(page.locator('.terminado')).toHaveCount(3);
  await expect(page.locator('.en-curso')).toHaveCount(1);
  expect((await tarjetas.nth(0).boundingBox())!.width).toBeGreaterThanOrEqual(140);

  const colores = (n: number) =>
    page.locator(`[data-dibujo="dibujo-${n}"] canvas`).evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let conColor = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) conColor++;
      }
      return conColor;
    });
  expect(await colores(0)).toBe(0);
  expect(await colores(4)).toBe(numeros.filter((n) => n > 0).length);
  expect(await colores(6)).toBe(numeros.slice(0, 80).filter((n) => n > 0).length);

  await capturar(info.outputPath('galeria.png'));
  await tarjetas.nth(1).tap();
  expect(await page.evaluate(() => window.elegidos)).toEqual(['dibujo-0']);
});

test('cada casilla de la miniatura ocupa pixeles fisicos enteros', async ({ page }) => {
  await abrirGaleria(page);
  const casilla = await page
    .locator('.tarjeta canvas')
    .first()
    .evaluate((c: HTMLCanvasElement) => (parseFloat(c.style.width) * devicePixelRatio) / c.width);
  expect(casilla).toBeGreaterThan(1);
  expect(casilla).toBeCloseTo(Math.round(casilla), 5);
});

test('se desplaza con un dedo, tambien con el dispositivo acostado', async ({ page }, info) => {
  await abrirGaleria(page);
  const { width, height } = page.viewportSize()!;
  const [corto, largo] = [Math.min(width, height), Math.max(width, height)];
  for (const [angulo, type] of [
    [0, 'portraitPrimary'],
    [90, 'landscapePrimary'],
    [270, 'landscapeSecondary'],
  ] as const) {
    const [ancho, alto] = angulo === 0 ? [corto, largo] : [largo, corto];
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: ancho,
      height: alto,
      deviceScaleFactor: 2,
      mobile: true,
      screenOrientation: { type, angle: angulo },
    });
    const clase = { 0: '', 90: 'giro-izquierda', 270: 'giro-derecha' }[angulo];
    await expect(page.locator('#app')).toHaveClass(clase);
    await page.locator('.galeria-lista').evaluate((e) => (e.scrollTop = 0));
    await capturar(info.outputPath(`galeria-${angulo}.png`));

    // Hacia la parte de arriba del dispositivo, que no siempre es la de la pantalla.
    const lejos = largo * 0.75;
    const cerca = largo * 0.35;
    const medio = corto / 2;
    if (angulo === 0) await deslizar([medio, lejos], [medio, cerca]);
    if (angulo === 90) await deslizar([lejos, medio], [cerca, medio]);
    if (angulo === 270) await deslizar([largo - lejos, medio], [largo - cerca, medio]);
    await expect.poll(() => recorrido(page), `giro ${angulo}`).toBeGreaterThan(150);
    expect(await page.evaluate(() => window.elegidos)).toEqual([]);

    // Despues de deslizar, un toque quieto sigue abriendo un dibujo.
    await page.waitForTimeout(2500);
    await page.locator('.galeria-lista').evaluate((e) => (e.scrollTop = 0));
    const caja = (await page.locator('.tarjeta').nth(1).boundingBox())!;
    await page.touchscreen.tap(caja.x + caja.width / 2, caja.y + caja.height / 2);
    expect(await page.evaluate(() => window.elegidos.splice(0))).toEqual(['dibujo-0']);
  }
});

test('sin dibujos no falla', async ({ page }) => {
  await abrirGaleria(page, []);
  await expect(page.locator('.tarjeta')).toHaveCount(0);
  await expect(adultos(page)).toBeVisible();
});

test('la zona de adultos se abre solo tras 3 segundos', async ({ page }, info) => {
  await abrirGaleria(page);
  const caja = (await adultos(page).boundingBox())!;
  const centro = { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
  const tocar = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    ...touchPoints: (typeof centro)[]
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const presionado = page.locator('.boton-adultos.presionado');

  await adultos(page).tap();
  await expect(presionado).toHaveCount(0);

  // Salir del boton cancela, aunque el dedo siga apoyado.
  await tocar('touchStart', centro);
  await expect(presionado).toHaveCount(1);
  await tocar('touchMove', { x: 200, y: 200 });
  await expect(presionado).toHaveCount(0);
  await tocar('touchEnd');

  await tocar('touchStart', centro);
  await page.waitForTimeout(1500);
  await capturar(info.outputPath('adultos.png'));
  expect(await vecesAdultos(page)).toBe(0);
  await tocar('touchEnd');
  await page.waitForTimeout(2000);
  expect(await vecesAdultos(page)).toBe(0);

  await tocar('touchStart', centro);
  await expect.poll(() => vecesAdultos(page)).toBe(1);
  await tocar('touchEnd');
});

test('la zona de adultos se abre manteniendo una tecla', async ({ page }) => {
  await abrirGaleria(page);
  await adultos(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.presionado')).toHaveCount(0);
  await page.keyboard.down('Space');
  await expect.poll(() => vecesAdultos(page)).toBe(1);
  await page.keyboard.up('Space');
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`la celebracion dura de 2 a 3 s y se limpia (${reducedMotion})`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion });
    await abrirGaleria(page);
    await page.evaluate(() => {
      window.fin = false;
      void window.modulos.celebrar(document.querySelector('#app')!).then(() => (window.fin = true));
    });
    await page.waitForTimeout(1200);
    const animadas = await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    );
    expect(animadas > 0).toBe(reducedMotion === 'no-preference');
    await capturar(info.outputPath('celebracion.png'));
    expect(await page.evaluate(() => window.fin)).toBe(false);
    await expect(page.locator('.celebracion')).toHaveCount(0, { timeout: 2500 });
    expect(await page.evaluate(() => window.fin)).toBe(true);
    await expect(page.locator('.tarjeta')).toHaveCount(TOTAL);
  });
}

test('el sonido espera el primer toque, no satura y se apaga', async ({ page }) => {
  await page.addInitScript(() => {
    window.notas = 0;
    // Para Chrome, page.evaluate ya cuenta como un toque: aqui solo valen los de verdad.
    let tocado = false;
    window.addEventListener('pointerup', () => (tocado = true), true);
    Object.defineProperty(navigator, 'userActivation', { get: () => ({ isActive: tocado }) });
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      window.notas++;
      return original.call(this);
    };
  });
  await abrirGaleria(page);
  const notasTras = (accion: 'pintar' | 'completar') =>
    page.evaluate((accion) => {
      window.notas = 0;
      const { sonarPintada, sonarNumeroCompleto } = window.modulos;
      if (accion === 'completar') sonarNumeroCompleto();
      else for (let i = 0; i < 100; i++) sonarPintada();
      return window.notas;
    }, accion);

  await page.evaluate(() => window.modulos.activarSonido(true));
  expect(await notasTras('completar')).toBe(0);
  await page.locator('.tarjeta').first().tap();
  await expect.poll(() => notasTras('completar')).toBe(3);
  await page.waitForTimeout(100);
  expect(await notasTras('pintar')).toBe(1);
  await page.evaluate(() => window.modulos.activarSonido(false));
  expect(await notasTras('completar')).toBe(0);
});

test('sin Web Audio se sigue jugando', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'AudioContext'));
  await abrirGaleria(page);
  await page.evaluate(() => window.modulos.activarSonido(true));
  await page.locator('.tarjeta').first().tap();
  await page.evaluate(() => {
    window.modulos.sonarPintada();
    window.modulos.sonarNumeroCompleto();
    window.modulos.sonarCelebracion();
  });
  expect(await page.evaluate(() => window.elegidos)).toHaveLength(1);
});
