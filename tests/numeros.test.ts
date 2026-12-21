import { describe, expect, it } from 'vitest';
import { caracterANumero } from '../src/logica/numeros';

describe('caracterANumero', () => {
  it('convierte vacio, cifras y letras', () => {
    expect(caracterANumero('.')).toBe(0);
    expect(caracterANumero('5')).toBe(5);
    expect(caracterANumero('c')).toBe(12);
  });

  it('respeta los limites 1, 9, 10 y 24', () => {
    expect(['1', '9', 'a', 'o'].map(caracterANumero)).toEqual([1, 9, 10, 24]);
  });

  it.each(['0', 'p', 'A', '', '12', ' '])('rechaza "%s"', (caracter) => {
    expect(() => caracterANumero(caracter)).toThrow('Caracter no valido');
  });
});
