import { expect, test } from '@playwright/test';
import { dino } from '../ayudas';

test.use({ serviceWorkers: 'block' });

/** Franjas de 5 filas con los 24 numeros: zonas grandes, tiras y casillas sueltas. */
const grande = {
  ...dino(),
  dificultad: 'dificil',
  ancho: 48,
  alto: 48,
  paleta: Array.from({ length: 24 }, (_, i) => `#${(0x30 + i * 8).toString(16)}8060`),
  filas: Array.from({ length: 48 }, (_, y) =>
    y % 5 === 4 ? '123456789abcdefghijklmno'.repeat(2) : (y % 10 < 5 ? '1' : 'k').repeat(48),
  ),
};

test('al pintar no quedan restos de los numeros', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  await page.route('**/dibujos/dino-verde.json', (ruta) => ruta.fulfill({ json: grande }));
  const contenido = () =>
    page.locator('.lienzo').evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  const abrir = async () => {
    await page.getByRole('button', { name: grande.titulo }).tap();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    return contenido();
  };
  await page.goto('');
  const inicial = await abrir();

  const caja = (await page.locator('.lienzo').boundingBox())!;
  const [x, y] = [caja.x + caja.width / 2, caja.y + caja.height / 2];
  for (const numero of [1, 20]) {
    await page.locator(`[data-numero="${numero}"]`).tap();
    // La ayuda redibuja las casillas que brillan mientras se pintan.
    await page.getByLabel('Ayuda').tap();
    await page.mouse.move(x - 80, y - 71);
    await page.mouse.down();
    await page.mouse.move(x + 70, y + 63, { steps: 6 });
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
  const pintado = await contenido();
  expect(pintado === inicial).toBe(false);

  // Al reabrir se dibuja todo desde cero: debe quedar identico. Con un color elegido los demas
  // numeros se aclaran, asi que se vuelve a elegir el mismo.
  await page.getByLabel('Volver').tap();
  await abrir();
  await page.locator('[data-numero="20"]').tap();
  await page.waitForTimeout(300);
  expect((await contenido()) === pintado).toBe(true);
  expect(errores).toEqual([]);
});
