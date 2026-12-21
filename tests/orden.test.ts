import { describe, expect, it } from 'vitest';
import type { Progreso } from '../src/datos/progreso';
import { ordenarGaleria, progresoUtil } from '../src/logica/orden';
import { mini } from './ayudas';

const dibujos = ['a', 'b', 'c', 'd'].map((id) => ({ ...mini('12'), id }));

function progreso(dibujoId: string, dia: number, cambios: Partial<Progreso> = {}): Progreso {
  return {
    dibujoId,
    version: 1,
    pintadas: Uint8Array.of(1, 0),
    completado: false,
    actualizado: `2026-12-0${dia}T10:00:00.000Z`,
    ...cambios,
  };
}

function ordenar(...progresos: Progreso[]): string {
  const mapa = new Map(progresos.map((p) => [p.dibujoId, p]));
  return ordenarGaleria(dibujos, mapa)
    .map((d) => d.id)
    .join('');
}

describe('ordenarGaleria', () => {
  it('pone primero el empezado mas reciente y deja el resto como llego', () => {
    expect(ordenar(progreso('b', 1), progreso('d', 3), progreso('c', 2))).toBe('dabc');
  });

  it('no adelanta los completados ni los que no tienen nada pintado', () => {
    const completado = progreso('d', 5, { pintadas: Uint8Array.of(1, 1), completado: true });
    const sinPintar = progreso('c', 4, { pintadas: new Uint8Array(2) });
    expect(ordenar(completado, sinPintar)).toBe('abcd');
    expect(ordenar(completado, sinPintar, progreso('b', 1))).toBe('bacd');
  });

  it('admite listas vacias y no modifica la recibida', () => {
    expect(ordenarGaleria([], new Map([['a', progreso('a', 1)]]))).toEqual([]);
    expect(ordenar()).toBe('abcd');
    ordenar(progreso('d', 1));
    expect(dibujos.map((d) => d.id).join('')).toBe('abcd');
  });

  it('ignora progreso de otra version, de otro tamano o de un dibujo que ya no existe', () => {
    expect(
      ordenar(
        progreso('b', 3, { version: 2 }),
        progreso('c', 2, { pintadas: Uint8Array.of(1) }),
        progreso('x', 4),
      ),
    ).toBe('abcd');
  });

  it('trata una fecha danada como la mas antigua', () => {
    const danado = progreso('c', 1, { actualizado: 'ayer' });
    expect(ordenar(danado)).toBe('cabd');
    expect(ordenar(danado, progreso('d', 1))).toBe('dabc');
  });
});

describe('progresoUtil', () => {
  it('devuelve el progreso solo si calza con el dibujo', () => {
    const bueno = progreso('a', 1);
    expect(progresoUtil(dibujos[0]!, new Map([['a', bueno]]))).toBe(bueno);
    expect(progresoUtil(dibujos[1]!, new Map([['a', bueno]]))).toBeUndefined();
  });
});
