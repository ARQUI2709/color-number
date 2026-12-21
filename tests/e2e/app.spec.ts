import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

let problemas: string[];

test.beforeEach(({ page, baseURL }) => {
  problemas = [];
  page.on('console', (m) => m.type() === 'error' && problemas.push(m.text()));
  page.on('pageerror', (error) => problemas.push(error.message));
  page.context().on('request', (r) => {
    const url = r.url();
    if (/^https?:/.test(url) && !url.startsWith(baseURL!)) problemas.push(`externa: ${url}`);
  });
});

test.afterEach(() => expect(problemas).toEqual([]));

const tarjetas = (page: Page) => page.locator('.tarjeta');

async function escribirSuma(page: Page, diferencia = 0): Promise<void> {
  const texto = (await page.locator('.operacion').textContent())!;
  const [a, b] = texto.match(/\d+/g)!.map(Number) as [number, number];
  for (const cifra of String(a + b + diferencia)) {
    await page.getByRole('button', { name: cifra, exact: true }).tap();
  }
  await page.getByRole('button', { name: 'Entrar' }).tap();
}

const abrirSuma = (page: Page) => page.getByLabel('Zona de adultos').tap();

/** Elige un numero y barre todo el lienzo: solo se pintan las casillas de ese numero. */
async function pintarNumero(page: Page, numero: number): Promise<void> {
  await page.locator(`[data-numero="${numero}"]`).tap();
  const caja = (await page.locator('.lienzo').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const tocar = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: object[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
  const [izquierda, derecha] = [caja.x + 1, caja.x + caja.width - 1];
  // Desde el centro: cerca de un boton, Chrome ajusta el toque hacia el y no empieza el trazo.
  await tocar('touchStart', { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 });
  let haciaDerecha = true;
  // El pincel alcanza 12 px a cada lado y la casilla mide mas de 16: 40 px no dejan huecos.
  for (let y = caja.y + 1; y < caja.y + caja.height; y += 40) {
    await tocar('touchMove', { x: haciaDerecha ? izquierda : derecha, y });
    await tocar('touchMove', { x: haciaDerecha ? derecha : izquierda, y });
    haciaDerecha = !haciaDerecha;
  }
  await tocar('touchEnd');
  await cdp.detach();
}

async function entrarAdultos(page: Page): Promise<void> {
  await page.goto('');
  await abrirSuma(page);
  await escribirSuma(page);
  await expect(page.getByRole('heading', { name: 'Zona de adultos' })).toBeVisible();
}

test('la galeria muestra todos los dibujos y funciona sin conexion', async ({ page, context }) => {
  const ids = JSON.parse(readFileSync('public/dibujos/catalogo.json', 'utf8')) as string[];
  await page.goto('');
  await expect(tarjetas(page)).toHaveCount(ids.length);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(tarjetas(page)).toHaveCount(ids.length);
  await tarjetas(page).last().tap();
  await expect(page.locator('.lienzo')).toBeVisible();
});

test('un toque abre la suma y solo la correcta deja entrar', async ({ page }) => {
  await page.goto('');
  // Un segundo toque seguido en el mismo sitio no debe activar nada de la suma.
  const caja = (await page.getByLabel('Zona de adultos').boundingBox())!;
  const [x, y] = [caja.x + caja.width / 2, caja.y + caja.height / 2];
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await expect(page.locator('.operacion')).toContainText('= ?');
  const primera = await page.locator('.operacion').textContent();
  await escribirSuma(page, 1);
  await expect(page.getByText('No es el resultado')).toBeVisible();
  expect(await page.locator('.operacion').textContent()).not.toBe(primera);
  await escribirSuma(page);
  await expect(page.getByRole('heading', { name: 'Zona de adultos' })).toBeVisible();
});

test('el dibujo completado pasa al final y al repetirlo vuelve al principio', async ({ page }) => {
  const ids = JSON.parse(readFileSync('public/dibujos/catalogo.json', 'utf8')) as string[];
  const orden = () =>
    tarjetas(page).evaluateAll((lista) => lista.map((t) => (t as HTMLElement).dataset['dibujo']));
  const recorrido = () => page.locator('.galeria-lista').evaluate((lista) => lista.scrollTop);
  const resto = ids.filter((id) => id !== 'dino-verde');
  await page.goto('');
  await page.locator('[data-dibujo="dino-verde"]').tap();
  for (let numero = 1; numero <= 5; numero++) await pintarNumero(page, numero);

  await expect(tarjetas(page)).toHaveCount(ids.length, { timeout: 10_000 });
  expect(await orden()).toEqual([...resto, 'dino-verde']);
  await expect(tarjetas(page).last().locator('.terminado')).toHaveCount(1);
  expect(await recorrido()).toBe(0);
  await expect(tarjetas(page).first()).toBeInViewport({ ratio: 0.9 });

  await tarjetas(page).last().tap();
  await page.getByLabel('Pintar otra vez').tap();
  await pintarNumero(page, 1);
  await page.getByLabel('Volver').tap();
  await expect(tarjetas(page).first()).toHaveClass(/en-curso/);
  expect(await orden()).toEqual(['dino-verde', ...resto]);
  await expect(page.locator('.terminado')).toHaveCount(0);
  expect(await recorrido()).toBe(0);
});

test('los colores se eligen en la zona de adultos y se conservan', async ({ page }, info) => {
  const fondo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await entrarAdultos(page);
  const opcion = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(opcion('Cielo')).toHaveAttribute('aria-pressed', 'true');
  expect(await fondo()).toBe('rgb(207, 233, 255)');
  await opcion('Arcoíris').tap();
  expect(await fondo()).toBe('rgb(255, 255, 255)');
  await opcion('Selva').tap();
  await expect(opcion('Selva')).toHaveAttribute('aria-pressed', 'true');
  await expect(opcion('Cielo')).toHaveAttribute('aria-pressed', 'false');
  await opcion('Selva').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('colores.png') });

  await page.reload();
  await expect(tarjetas(page).first()).toBeVisible();
  expect(await fondo()).toBe('rgb(203, 247, 208)');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#cbf7d0');
  await tarjetas(page).first().tap();
  await expect(page.locator('.lienzo')).toBeVisible();
});

test('crea un dibujo desde una imagen, lo respalda y lo restaura', async ({ page }, info) => {
  await entrarAdultos(page);
  await page.getByRole('button', { name: 'Crear dibujo desde una imagen' }).tap();

  await page.locator('input[type=file]').setInputFiles({
    name: 'rota.png',
    mimeType: 'image/png',
    buffer: Buffer.from('esto no es una imagen'),
  });
  await expect(page.getByRole('button', { name: 'Elegir imagen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Seguir' })).toHaveCount(0);

  await page.locator('input[type=file]').setInputFiles('public/iconos/icono-512.png');
  const seguir = page.getByRole('button', { name: 'Seguir' });
  await expect(seguir).toBeEnabled({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('ajustar.png') });
  await seguir.tap();
  await page.getByLabel('Título (opcional)').fill('Mi T-Rex');
  await page.screenshot({ path: info.outputPath('retocar.png') });
  await page.getByRole('button', { name: 'Guardar', exact: true }).tap();
  await expect(page.getByText('«Mi T-Rex» quedó de primero en la galería.')).toBeVisible();

  // Con la hoja de compartir del sistema no habria descarga que revisar.
  await page.evaluate(() => Object.assign(navigator, { canShare: undefined, share: undefined }));
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Guardar respaldo' }).tap();
  const respaldo = info.outputPath('respaldo.json');
  await (await descarga).saveAs(respaldo);

  await page.getByRole('button', { name: 'Borrar Mi T-Rex' }).tap();
  await page.getByRole('button', { name: 'Borrar', exact: true }).last().tap();
  await expect(page.getByText('«Mi T-Rex» se borró.')).toBeVisible();

  const selector = page.locator('input[type=file][accept*=json]');
  await selector.setInputFiles({
    name: 'ajeno.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hola":1}'),
  });
  await expect(page.getByText('no es un respaldo de este juego')).toBeVisible();
  await selector.setInputFiles(respaldo);
  await page.getByRole('button', { name: 'Restaurar', exact: true }).tap();
  await expect(page.getByText('Restaurado:')).toBeVisible();

  await page.goto('');
  await expect(tarjetas(page).first()).toHaveAccessibleName('Mi T-Rex');
  await page.screenshot({ path: info.outputPath('galeria.png') });
});
