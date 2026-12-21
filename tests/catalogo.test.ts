import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { listarIncluidos } from '../src/datos/catalogo';
import { dino } from './ayudas';

let archivos: Record<string, unknown>;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string) => {
    const nombre = /dibujos\/(.+)\.json$/.exec(url)![1]!;
    return nombre in archivos
      ? Response.json(archivos[nombre])
      : new Response(null, { status: 404 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const conId = (id: string) => ({ ...dino(), id });

it('respeta el orden del catalogo', async () => {
  archivos = { catalogo: ['b', 'a'], a: conId('a'), b: conId('b') };
  expect((await listarIncluidos()).map(({ id }) => id)).toEqual(['b', 'a']);
  expect(console.warn).not.toHaveBeenCalled();
});

it('omite los que fallan y avisa', async () => {
  archivos = { catalogo: ['falta', 'roto', 'a'], roto: { id: 'roto' }, a: conId('a') };
  expect((await listarIncluidos()).map(({ id }) => id)).toEqual(['a']);
  expect(console.warn).toHaveBeenCalledTimes(2);
});

it('rechaza si fallan todos o no hay catalogo', async () => {
  archivos = { catalogo: ['falta'] };
  await expect(listarIncluidos()).rejects.toThrow('ningun dibujo');
  archivos = {};
  await expect(listarIncluidos()).rejects.toThrow('404');
});
