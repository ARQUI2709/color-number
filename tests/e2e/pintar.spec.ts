import { writeFileSync } from 'node:fs';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import type { Punto } from '../../src/logica/geometria';
import { crearEstado } from '../../src/logica/pintar';
import { ajustarVista } from '../../src/logica/vista';
import { dino } from '../ayudas';

const dibujo = dino();
const { numeros } = crearEstado(dibujo);

type Dedo = Punto & { id: number };
type Fase = 'touchStart' | 'touchMove' | 'touchEnd';

let cdp: CDPSession;
let problemas: string[];

/** En touchEnd se listan los dedos que siguen apoyados. */
async function tocar(type: Fase, ...touchPoints: Dedo[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
}

async function arrastrar(...puntos: Punto[]): Promise<void> {
  await tocar('touchStart', { id: 0, ...puntos[0]! });
  for (const punto of puntos.slice(1)) await tocar('touchMove', { id: 0, ...punto });
  await tocar('touchEnd');
}

/** Centro en pantalla de una casilla, con el dibujo completo a la vista. */
async function casilla(page: Page, x: number, y: number): Promise<Punto> {
  const caja = (await page.locator('.lienzo').boundingBox())!;
  const giro = await page.evaluate(() =>
    innerWidth > innerHeight ? (screen.orientation.angle === 90 ? -90 : 90) : 0,
  );
  const area = { ancho: caja.width, alto: caja.height };
  const vista = ajustarVista(giro ? { ancho: area.alto, alto: area.ancho } : area, dibujo);
  const a = vista.x + (x + 0.5) * vista.escala;
  const b = vista.y + (y + 0.5) * vista.escala;
  if (giro === -90) return { x: caja.x + b, y: caja.y + caja.height - a };
  if (giro === 90) return { x: caja.x + caja.width - b, y: caja.y + a };
  return { x: caja.x + a, y: caja.y + b };
}

const boton = (page: Page, numero: number) => page.locator(`[data-numero="${numero}"]`);

async function abrirDino(page: Page): Promise<void> {
  await page.goto('');
  await page.getByRole('button', { name: dibujo.titulo }).tap();
  await expect(page.locator('.lienzo')).toBeVisible();
}

async function pintarNumero(page: Page, numero: number): Promise<void> {
  await boton(page, numero).tap();
  for (let y = 0; y < dibujo.alto; y++) {
    const fila = [...numeros.slice(y * dibujo.ancho, (y + 1) * dibujo.ancho)];
    if (!fila.includes(numero)) continue;
    // Un solo salto de lado a lado: el trazo no puede dejar huecos.
    await arrastrar(
      await casilla(page, fila.indexOf(numero), y),
      await casilla(page, fila.lastIndexOf(numero), y),
    );
  }
}

test.beforeEach(async ({ page, baseURL }) => {
  problemas = [];
  page.on('console', (m) => m.type() === 'error' && problemas.push(m.text()));
  page.on('pageerror', (error) => problemas.push(error.message));
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!)) problemas.push(`peticion externa: ${r.url()}`);
  });
  cdp = await page.context().newCDPSession(page);
});

test.afterEach(() => expect(problemas).toEqual([]));

test('completa el dibujo arrastrando, sin huecos', async ({ page }) => {
  await abrirDino(page);
  await expect(page.locator('.numero')).toHaveCount(5);
  for (let numero = 1; numero <= 5; numero++) {
    await pintarNumero(page, numero);
    await expect(page.locator('.numero')).toHaveCount(5 - numero);
  }
  // Tras la celebracion vuelve solo a la galeria, con el dibujo marcado como terminado.
  await expect(page.locator('.celebracion')).toBeVisible();
  await page.getByRole('button', { name: `${dibujo.titulo}, terminado` }).tap();
  await expect(page.locator('.numero')).toHaveCount(0);
  await page.getByLabel('Pintar otra vez').tap();
  await expect(page.locator('.numero')).toHaveCount(5);
});

test('al recargar conserva lo pintado y se puede continuar', async ({ page }) => {
  await abrirDino(page);
  await pintarNumero(page, 1);
  await expect(page.locator('.numero')).toHaveCount(4);
  await abrirDino(page);
  await expect(page.locator('.numero')).toHaveCount(4);
  await pintarNumero(page, 2);
  await expect(page.locator('.numero')).toHaveCount(3);
  await page.getByLabel('Volver').tap();
  await page.getByRole('button', { name: dibujo.titulo }).tap();
  await expect(page.locator('.numero')).toHaveCount(3);
});

test('todos los botones caben, grandes y a la vista', async ({ page }) => {
  await abrirDino(page);
  const { width, height } = page.viewportSize()!;
  for (let numero = 1; numero <= 5; numero++) {
    const caja = (await boton(page, numero).boundingBox())!;
    expect(caja.width).toBeGreaterThanOrEqual(64);
    expect(Math.min(caja.x, caja.y)).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(width);
    expect(caja.y + caja.height).toBeLessThanOrEqual(height);
  }
});

test('al girar el dispositivo hacia cualquier lado, el juego sigue en vertical', async ({
  page,
}, info) => {
  await abrirDino(page);
  const { width, height } = page.viewportSize()!;
  const [corto, largo] = [Math.min(width, height), Math.max(width, height)];
  for (const [type, angle] of [
    ['landscapePrimary', 90],
    ['landscapeSecondary', 270],
  ] as const) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: largo,
      height: corto,
      deviceScaleFactor: 2,
      mobile: true,
      screenOrientation: { type, angle },
    });
    await expect(page.locator('#app')).toHaveClass(
      angle === 90 ? 'giro-izquierda' : 'giro-derecha',
    );
    const pantalla = page.locator('.pantalla');
    expect(await pantalla.evaluate((e) => [e.clientWidth, e.clientHeight])).toEqual([corto, largo]);
    expect(await pantalla.boundingBox()).toEqual({ x: 0, y: 0, width: largo, height: corto });
    // La parte de arriba del juego queda en la parte de arriba del dispositivo.
    const lienzo = (await page.locator('.lienzo').boundingBox())!;
    const paleta = (await page.locator('.paleta').boundingBox())!;
    expect(lienzo.x < paleta.x).toBe(angle === 90);
    // page.screenshot() devolveria la ventana a su orientacion inicial.
    const { data } = await cdp.send('Page.captureScreenshot');
    writeFileSync(info.outputPath(`giro-${angle}.png`), data, 'base64');
    const numero = angle === 90 ? 1 : 2;
    await pintarNumero(page, numero);
    await expect(boton(page, numero)).toHaveCount(0);
    expect(await page.evaluate(() => innerWidth > innerHeight)).toBe(true);
  }
});

test('al completar un numero, los botones se acomodan solo al levantar el dedo', async ({
  page,
}) => {
  await abrirDino(page);
  await boton(page, 3).tap();
  const antes = await boton(page, 4).boundingBox();
  const lienzo = await page.locator('.lienzo').boundingBox();
  const ojo = numeros.indexOf(3);
  const punto = await casilla(page, ojo % dibujo.ancho, Math.floor(ojo / dibujo.ancho));
  await tocar('touchStart', { id: 0, ...punto });
  await expect(page.locator('.despedido')).toHaveCount(1);
  expect(await boton(page, 4).boundingBox()).toEqual(antes);
  await tocar('touchEnd');
  await expect(page.locator('.numero')).toHaveCount(4);
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
  expect(await page.locator('.lienzo').boundingBox()).toEqual(lienzo);
});

/** Fondo de cada casilla (suma de canales), leido en el canvas cerca de su esquina. */
async function fondos(page: Page): Promise<number[]> {
  const lienzo = page.locator('.lienzo');
  const { ancho, alto, densidad } = await lienzo.evaluate((c: HTMLCanvasElement) => ({
    ancho: c.clientWidth,
    alto: c.clientHeight,
    densidad: c.width / c.clientWidth,
  }));
  const vista = ajustarVista({ ancho, alto }, dibujo);
  const punto = (desde: number, posicion: number) =>
    Math.round((desde + (posicion + 0.2) * vista.escala) * densidad);
  const puntos = Array.from(numeros, (_, i) => [
    punto(vista.x, i % dibujo.ancho),
    punto(vista.y, Math.floor(i / dibujo.ancho)),
  ]);
  return lienzo.evaluate((elemento, puntos: number[][]): number[] => {
    const c = elemento as HTMLCanvasElement;
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    return puntos.map(([x, y]) => {
      const i = (y! * c.width + x!) * 4;
      return data[i]! + data[i + 1]! + data[i + 2]!;
    });
  }, puntos);
}

/** Pixeles del canvas; una captura de pantalla podria variar por otras causas. */
const contenido = (page: Page) =>
  page.locator('canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());

test('al elegir un color cambian los numeros, no los fondos, y al completarlo todo vuelve', async ({
  page,
}) => {
  await abrirDino(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const inicial = await fondos(page);
  const sinElegir = await contenido(page);

  await boton(page, 3).tap();
  await expect.poll(() => contenido(page)).not.toBe(sinElegir);
  expect(await fondos(page)).toEqual(inicial);

  // El ojo es una sola casilla: al pintarlo se completa el 3 y se deja de elegir.
  const ojo = numeros.indexOf(3);
  const punto = await casilla(page, ojo % dibujo.ancho, Math.floor(ojo / dibujo.ancho));
  await arrastrar(punto, { x: punto.x + 1, y: punto.y });
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
  const terminado = inicial.map((fondo, i) => (i === ojo ? 0x26 + 0x32 + 0x38 : fondo));
  await expect.poll(() => fondos(page)).toEqual(terminado);

  // Igual que al abrirlo de nuevo, sin ningun color elegido.
  await page.getByLabel('Volver').tap();
  await page.getByRole('button', { name: dibujo.titulo }).tap();
  await expect.poll(() => fondos(page)).toEqual(terminado);
});

test('un dedo no mueve la pantalla y dos dedos amplian sin pintar', async ({ page }) => {
  await abrirDino(page);
  await boton(page, 1).tap();
  const inicial = await boton(page, 1).getAttribute('aria-label');
  const { x, y } = (await page.locator('.lienzo').boundingBox())!;
  const cajas = () =>
    page.evaluate(() => [
      scrollX,
      scrollY,
      visualViewport!.scale,
      visualViewport!.offsetTop,
      ...[...document.querySelectorAll('.lienzo, .control, .numero')].flatMap((e) => {
        const caja = e.getBoundingClientRect();
        return [caja.x, caja.y, caja.width];
      }),
    ]);
  await page.waitForTimeout(300); // Termina la transicion del boton elegido.
  const antes = await cajas();
  await arrastrar({ x: x + 3, y: y + 3 }, { x: x + 3, y: y + 200 }, { x: x + 3, y: y + 3 });
  expect(await cajas()).toEqual(antes);
  expect(await boton(page, 1).getAttribute('aria-label')).toBe(inicial);

  // Los dos dedos empiezan sobre casillas vacias; al ampliar pasan por encima del dibujo.
  const a = await casilla(page, 0, 0);
  const b = await casilla(page, 1, 0);
  const lejos = await casilla(page, 8, 8);
  const foto = await page.locator('.lienzo').screenshot();
  await tocar('touchStart', { id: 0, ...a });
  await tocar('touchStart', { id: 0, ...a }, { id: 1, ...b });
  await tocar('touchMove', { id: 0, ...a }, { id: 1, ...lejos });
  await tocar('touchEnd', { id: 0, ...a });
  // El dedo que queda no pinta aunque cruce casillas correctas.
  await tocar('touchMove', { id: 0, ...lejos });
  await tocar('touchEnd');
  expect(await boton(page, 1).getAttribute('aria-label')).toBe(inicial);
  expect(await cajas()).toEqual(antes);
  expect((await page.locator('.lienzo').screenshot()).equals(foto)).toBe(false);
});

test('se puede arrastrar desde el boton hasta el dibujo', async ({ page }) => {
  await abrirDino(page);
  const caja = (await boton(page, 5).boundingBox())!;
  const pie = await casilla(page, 3, 11);
  await arrastrar({ x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 }, pie);
  await expect(boton(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await expect(boton(page, 5)).not.toHaveAttribute('aria-label', 'Número 5, faltan 6');
});

test('la guia aparece a los 6 s sin pintar y la bombilla ayuda', async ({ page }) => {
  await page.clock.install({ time: 0 });
  await abrirDino(page);
  await expect(page.locator('.numero')).toHaveCount(5);
  await page.clock.pauseAt(60_000);
  await boton(page, 2).tap(); // Reinicia la cuenta.
  await page.clock.runFor(100);
  const quieto = await contenido(page);
  await page.clock.runFor(5899); // 5999 ms desde que se eligio.
  expect((await contenido(page)) === quieto).toBe(true);
  await page.clock.runFor(301);
  expect((await contenido(page)) === quieto).toBe(false);

  await abrirDino(page);
  await expect(page.locator('.numero')).toHaveCount(5);
  await page.getByLabel('Ayuda').tap();
  await expect(boton(page, 1)).toHaveClass(/brilla/);
  await page.clock.runFor(4000);
  await expect(page.locator('.brilla')).toHaveCount(0);
});

/** Un trazo por la primera fila donde esta el numero, de punta a punta. */
async function trazarFila(page: Page, numero: number): Promise<void> {
  const y = Math.floor(numeros.indexOf(numero) / dibujo.ancho);
  const fila = [...numeros.slice(y * dibujo.ancho, (y + 1) * dibujo.ancho)];
  await arrastrar(
    await casilla(page, fila.indexOf(numero), y),
    await casilla(page, fila.lastIndexOf(numero), y),
  );
}

test('tocar otra vez el color elegido lo deja de elegir y el dedo ya no pinta', async ({
  page,
}) => {
  await abrirDino(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const sinElegir = await contenido(page);
  const etiqueta = await boton(page, 1).getAttribute('aria-label');

  await boton(page, 1).tap();
  await expect(boton(page, 1)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => contenido(page)).not.toBe(sinElegir);
  await boton(page, 1).tap();
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
  // El dibujo vuelve a verse como sin ningun color elegido.
  await expect.poll(() => contenido(page)).toBe(sinElegir);

  await trazarFila(page, 1);
  expect(await boton(page, 1).getAttribute('aria-label')).toBe(etiqueta);
  expect(await contenido(page)).toBe(sinElegir);
  // La bombilla, sin color elegido, senala un boton.
  await page.getByLabel('Ayuda').tap();
  await expect(page.locator('.numero.brilla')).toHaveCount(1);
});

test('tras dejar de elegir un color se puede elegir otro y pintar', async ({ page }) => {
  await abrirDino(page);
  const etiqueta = await boton(page, 2).getAttribute('aria-label');
  await boton(page, 1).tap();
  await boton(page, 1).tap();
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
  await boton(page, 2).tap();
  await expect(boton(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await trazarFila(page, 2);
  await expect(boton(page, 2)).not.toHaveAttribute('aria-label', etiqueta!);
  // Y el mismo color se puede volver a elegir tras soltarlo.
  await boton(page, 2).tap();
  await expect(boton(page, 2)).toHaveAttribute('aria-pressed', 'false');
  await boton(page, 2).tap();
  await expect(boton(page, 2)).toHaveAttribute('aria-pressed', 'true');
});

test('arrastrar desde el color ya elegido hasta el dibujo sigue pintando', async ({ page }) => {
  await abrirDino(page);
  await boton(page, 5).tap();
  const etiqueta = await boton(page, 5).getAttribute('aria-label');
  const caja = (await boton(page, 5).boundingBox())!;
  const pie = await casilla(page, 3, 11);
  await arrastrar({ x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 }, pie);
  await expect(boton(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await expect(boton(page, 5)).not.toHaveAttribute('aria-label', etiqueta!);
});
