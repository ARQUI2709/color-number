import { describe, expect, it } from 'vitest';
import {
  alternarColor,
  buscarPendientes,
  calcularAvance,
  contarPendientes,
  crearEstado,
  estaCompleto,
  llenadoAnillo,
  pintarCasilla,
  pintarTrazo,
} from '../src/logica/pintar';
import { dino, mini } from './ayudas';

const p = (x: number, y: number) => ({ x, y });

describe('pintarCasilla', () => {
  it('pinta la correcta y no cambia nada al repetir', () => {
    const estado = crearEstado(mini('12'));
    expect(pintarCasilla(estado, 0, 0, 1)).toBe('pintada');
    expect(pintarCasilla(estado, 0, 0, 1)).toBe('ignorada');
    expect([...estado.pintadas]).toEqual([1, 0]);
  });

  it('deja igual otro numero, las vacias y lo que esta fuera', () => {
    const estado = crearEstado(mini('2.'));
    expect(pintarCasilla(estado, 0, 0, 1)).toBe('otroNumero');
    expect(pintarCasilla(estado, 1, 0, 1)).toBe('ignorada');
    expect(pintarCasilla(estado, 1, 0, 0)).toBe('ignorada');
    for (const [x, y] of [
      [-1, 0],
      [2, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      expect(pintarCasilla(estado, x, y, 2)).toBe('ignorada');
    }
    expect([...estado.pintadas]).toEqual([0, 0]);
  });
});

describe('pintarTrazo', () => {
  it('cruza un 2 sin interrumpirse y pinta ambos 3', () => {
    const estado = crearEstado(mini('323'));
    expect(pintarTrazo(estado, p(0.5, 0.5), p(2.5, 0.5), 3, 0)).toEqual([0, 2]);
    expect([...estado.pintadas]).toEqual([1, 0, 1]);
  });

  it('no deja huecos en un movimiento muy rapido', () => {
    const estado = crearEstado(mini('1'.repeat(48)));
    pintarTrazo(estado, p(-20, 0.5), p(90, 0.5), 1, 0);
    expect(estaCompleto(estado)).toBe(true);
  });

  it('en diagonal rapida pinta todas las casillas que cruza', () => {
    const estado = crearEstado(mini(...Array.from({ length: 10 }, () => '1'.repeat(10))));
    pintarTrazo(estado, p(0.5, 0.2), p(9.5, 9.7), 1, 0);
    for (let paso = 0; paso <= 1000; paso++) {
      const x = Math.floor(0.5 + (9 * paso) / 1000);
      const y = Math.floor(0.2 + (9.5 * paso) / 1000);
      expect(estado.pintadas[y * 10 + x]).toBe(1);
    }
  });

  it('sale del dibujo y vuelve a entrar', () => {
    const estado = crearEstado(mini('11', '..', '11'));
    pintarTrazo(estado, p(0.5, 0.5), p(-3, 1.5), 1, 0);
    pintarTrazo(estado, p(-3, 1.5), p(1.5, 2.5), 1, 0);
    expect(estado.pintadas[0]).toBe(1);
    expect(estado.pintadas[5]).toBe(1);
  });

  // Casillas de 30 px: el dedo esta arriba de la casilla, a 12 o 13 px de su borde.
  it.each([
    [12, 1],
    [13, 0],
  ])('a %i px del borde pinta %i casillas', (px, cantidad) => {
    const estado = crearEstado(mini('.', '1'));
    const dedo = p(0.5, 1 - px / 30);
    expect(pintarTrazo(estado, dedo, dedo, 1, 12 / 30)).toHaveLength(cantidad);
  });

  it.each([
    [12, 1],
    [13, 0],
  ])('a %i px de la esquina en diagonal pinta %i', (px, cantidad) => {
    const estado = crearEstado(mini('..', '.1'));
    const lado = px / Math.SQRT2 / 30;
    const dedo = p(1 - lado, 1 - lado);
    expect(pintarTrazo(estado, dedo, dedo, 1, 12 / 30)).toHaveLength(cantidad);
  });
});

describe('avance', () => {
  it('no esta completo si falta exactamente una', () => {
    const estado = crearEstado(dino());
    const ultima = buscarPendientes(estado, 3)[0]!;
    estado.numeros.forEach((numero, i) => {
      if (numero !== 0 && i !== ultima) estado.pintadas[i] = 1;
    });
    expect(estaCompleto(estado)).toBe(false);
    expect(contarPendientes(estado)).toEqual(new Map([[3, 1]]));
    estado.pintadas[ultima] = 1;
    expect(estaCompleto(estado)).toBe(true);
  });

  it('calcula la fraccion de cada numero', () => {
    const estado = crearEstado(mini('1111'));
    expect(calcularAvance(estado, 1)).toBe(0);
    pintarCasilla(estado, 0, 0, 1);
    expect(calcularAvance(estado, 1)).toBe(0.25);
    expect(calcularAvance(estado, 9)).toBe(0);
  });

  it('el anillo solo se cierra al completar', () => {
    expect(llenadoAnillo(66 / 67)).toBeLessThan(0.95);
    expect(llenadoAnillo(0.5)).toBe(0.5);
    expect(llenadoAnillo(1)).toBe(1);
  });
});

describe('alternarColor', () => {
  it('sin color elegido, tocar un boton lo elige', () => {
    expect(alternarColor(null, 2)).toBe(2);
  });

  it('tocar otro boton cambia de color', () => {
    expect(alternarColor(2, 4)).toBe(4);
  });

  it('tocar otra vez el elegido lo deja de elegir, y un toque mas lo vuelve a elegir', () => {
    expect(alternarColor(2, 2)).toBeNull();
    expect(alternarColor(alternarColor(2, 2), 2)).toBe(2);
  });
});
