import { describe, expect, it } from 'vitest';
import { leerDibujo } from '../src/logica/dibujo';
import { borrarZona, cambiarColorZona, obtenerZona, unirZona } from '../src/logica/retocar';
import { mini } from './ayudas';

const PALETA = ['#110000', '#220000', '#330000', '#440000', '#550000', '#660000'];

/** Seis colores: uno mas que el minimo del nivel facil. */
function dibujo() {
  return { ...mini('111122', '111.22', '334456', '3344.6'), paleta: [...PALETA] };
}

function colorEn({ filas, paleta }: ReturnType<typeof dibujo>, x: number, y: number) {
  const caracter = filas[y]![x]!;
  return caracter === '.' ? null : paleta[Number(caracter) - 1];
}

describe('obtenerZona', () => {
  it('reune solo casillas contiguas por un lado', () => {
    const separado = mini('1.1', '.1.', '11.');
    expect(obtenerZona(separado, 0, 0)).toEqual([0]);
    expect(obtenerZona(separado, 1, 1).sort((a, b) => a - b)).toEqual([4, 6, 7]);
  });

  it('no pasa de un borde al otro', () => {
    expect(obtenerZona(mini('..1', '1..'), 2, 0)).toEqual([2]);
  });

  it('devuelve [] en una casilla vacia o fuera del dibujo', () => {
    expect(obtenerZona(dibujo(), 3, 1)).toEqual([]);
    expect(obtenerZona(dibujo(), -1, 0)).toEqual([]);
    expect(obtenerZona(dibujo(), 6, 0)).toEqual([]);
  });

  it('recorre el dibujo mas grande sin desbordar', () => {
    const filas = Array.from({ length: 48 }, () => '1'.repeat(48));
    expect(obtenerZona(mini(...filas), 20, 20)).toHaveLength(48 * 48);
  });
});

describe('retocar', () => {
  it('cambia el color, retira el que ya no se usa y numera otra vez', () => {
    const original = dibujo();
    const nuevo = cambiarColorZona(original, 4, 2, 4);
    expect(nuevo.paleta).toHaveLength(5);
    expect(nuevo.paleta).not.toContain('#550000');
    expect(colorEn(nuevo, 4, 2)).toBe('#440000');
    expect(nuevo.paleta.slice(0, 2)).toEqual(['#110000', '#440000']);
    expect(nuevo.version).toBe(original.version + 1);
    expect(leerDibujo(nuevo)).toEqual(nuevo);
    expect(original).toEqual(dibujo());
  });

  it('une la zona a la vecina con mas borde en comun', () => {
    // El 6 toca un 2 arriba y un 5 a la izquierda: en un empate gana la primera vecina.
    expect(colorEn(unirZona(dibujo(), 5, 3), 5, 3)).toBe('#220000');
    const conMasBorde = { ...dibujo(), filas: ['111122', '111522', '334456', '3344.6'] };
    expect(colorEn(unirZona(conMasBorde, 3, 1), 3, 1)).toBe('#110000');
  });

  it('borra la zona', () => {
    const nuevo = borrarZona(dibujo(), 4, 2);
    expect(colorEn(nuevo, 4, 2)).toBeNull();
    expect(nuevo.paleta).toHaveLength(5);
  });

  it('puede quedar con menos colores que el minimo del nivel', () => {
    const conCinco = borrarZona(dibujo(), 4, 2);
    expect(borrarZona(conCinco, 5, 3).paleta).toHaveLength(4);
    expect(unirZona(conCinco, 5, 3).paleta).toHaveLength(4);
    expect(cambiarColorZona(conCinco, 5, 3, 1).paleta).toHaveLength(4);
  });

  it('falla sin modificar el original si se quedaria sin colores', () => {
    const unColor = { ...mini('11', '1.'), paleta: ['#110000'] };
    const copia = structuredClone(unColor);
    expect(() => borrarZona(unColor, 0, 0)).toThrow('sin colores');
    expect(unColor).toEqual(copia);
  });

  it('falla con un mensaje claro si no hay zona, vecina o color', () => {
    expect(() => borrarZona(dibujo(), 3, 1)).toThrow('no hay ningún color');
    expect(() => cambiarColorZona(dibujo(), 0, 0, 7)).toThrow('del 1 al 6');
    expect(() => cambiarColorZona(dibujo(), 0, 0, 0)).toThrow('del 1 al 6');
    expect(() => unirZona(mini('1.2'), 0, 0)).toThrow('sola');
  });
});
