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

/** Mantiene presionado el boton de adultos, como un dedo. */
async function mantener(page: Page, ms: number): Promise<void> {
  const caja = (await page.locator('.boton-adultos').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const punto = { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [punto] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function entrarAdultos(page: Page): Promise<void> {
  await page.goto('');
  await mantener(page, 3300);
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

test('la zona de adultos exige 3 s y la suma correcta', async ({ page }) => {
  await page.goto('');
  await mantener(page, 1500);
  await expect(page.locator('.operacion')).toHaveCount(0);
  await mantener(page, 3300);
  const primera = await page.locator('.operacion').textContent();
  await escribirSuma(page, 1);
  await expect(page.getByText('No es el resultado')).toBeVisible();
  expect(await page.locator('.operacion').textContent()).not.toBe(primera);
  await escribirSuma(page);
  await expect(page.getByRole('heading', { name: 'Zona de adultos' })).toBeVisible();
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
