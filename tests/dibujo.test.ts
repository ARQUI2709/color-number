import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leerDibujo, type Dificultad } from '../src/logica/dibujo';
import { leerJson, RUTA_DINO } from './ayudas';

function conColores(dificultad: Dificultad, cantidad: number): unknown {
  return {
    ...leerJson(RUTA_DINO),
    dificultad,
    ancho: 25,
    alto: 1,
    filas: ['123456789abcdefghijklmno'.slice(0, cantidad).padEnd(25, '.')],
    paleta: Array.from({ length: cantidad }, () => '#112233'),
  };
}

describe('dibujos publicados', () => {
  const archivos = readdirSync('public/dibujos').filter((archivo) => archivo !== 'catalogo.json');

  it('el catalogo los nombra a todos, una sola vez', () => {
    const ids = JSON.parse(readFileSync('public/dibujos/catalogo.json', 'utf8')) as string[];
    expect(ids.map((id) => `${id}.json`).sort()).toEqual([...archivos].sort());
  });

  it.each(archivos)('%s es valido y su id coincide', (archivo) => {
    const dibujo = leerDibujo(leerJson(`public/dibujos/${archivo}`));
    expect(`${dibujo.id}.json`).toBe(archivo);
  });
});

describe('leerDibujo', () => {
  it.each([
    ['facil', 5],
    ['facil', 10],
    ['medio', 9],
    ['medio', 18],
    ['dificil', 12],
    ['dificil', 24],
  ] as const)('acepta %s con %i colores', (dificultad, cantidad) => {
    expect(leerDibujo(conColores(dificultad, cantidad)).paleta).toHaveLength(cantidad);
  });

  it.each([
    ['facil', 4],
    ['facil', 11],
    ['medio', 8],
    ['medio', 19],
    ['dificil', 11],
  ] as const)('rechaza %s con %i colores', (dificultad, cantidad) => {
    expect(() => leerDibujo(conColores(dificultad, cantidad))).toThrow('admite de');
  });

  it('rechaza 25 colores con un mensaje claro', () => {
    expect(() => leerDibujo(conColores('dificil', 25))).toThrow('el maximo es 24');
  });

  it('rechaza una fila con una casilla menos y dice cual es', () => {
    const json = leerJson(RUTA_DINO);
    const filas = [...(json['filas'] as string[])];
    filas[2] = filas[2]!.slice(1);
    expect(() => leerDibujo({ ...json, filas })).toThrow('la fila 3 tiene 11 casillas');
  });

  it.each([
    ['texto suelto', 'hola'],
    ['null', null],
    ['faltan filas', { ...leerJson(RUTA_DINO), alto: 13 }],
    ['color mal escrito', { ...leerJson(RUTA_DINO), paleta: ['rojo', '#1', '#2', '#3', '#4'] }],
    ['id con espacios', { ...leerJson(RUTA_DINO), id: 'Mi Dino' }],
    [
      'numero sin usar',
      { ...leerJson(RUTA_DINO), paleta: Array.from({ length: 6 }, () => '#112233') },
    ],
  ])('rechaza: %s', (_, json) => {
    expect(() => leerDibujo(json)).toThrow('Dibujo no valido');
  });
});
