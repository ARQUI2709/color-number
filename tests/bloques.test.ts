import { describe, expect, it } from 'vitest';
import { agrupar, casillasDe, ladoBloque, tamanoLetra } from '../src/logica/bloques';
import { contraste, grisesDePaleta } from '../src/logica/colores';
import { crearEstado } from '../src/logica/pintar';
import { TEMAS } from '../src/logica/temas';
import { mini, textoDeTema } from './ayudas';

/** Un iPhone con el dibujo de 48 casillas completo. */
const LEJOS = 358 / 48;

function repartir(filas: string[], escala = LEJOS, pintadas: number[] = []) {
  const { numeros, dibujo } = crearEstado(mini(...filas));
  const pendientes = [...numeros.keys()].filter((i) => numeros[i] !== 0 && !pintadas.includes(i));
  const bloques = agrupar(pendientes, numeros, dibujo.ancho, escala);
  for (const bloque of bloques) {
    for (const i of casillasDe(bloque, dibujo.ancho)) expect(numeros[i]).toBe(bloque.numero);
  }
  // Cada pendiente, en un bloque y solo en uno.
  const cubiertas = bloques.flatMap((b) => casillasDe(b, dibujo.ancho)).sort((a, b) => a - b);
  expect(cubiertas).toEqual(pendientes);
  return bloques;
}

const medidas = (bloques: { ancho: number; alto: number }[]) =>
  bloques.map(({ ancho, alto }) => `${ancho}x${alto}`);

describe('bloques de numeros', () => {
  it('una zona grande se reparte en cuadrados con un solo numero', () => {
    expect(medidas(repartir(Array(6).fill('111111')))).toEqual(['3x3', '3x3', '3x3', '3x3']);
  });

  it('de cerca, cada casilla lleva su numero', () => {
    expect(medidas(repartir(['11', '11'], 14))).toEqual(['1x1', '1x1', '1x1', '1x1']);
    expect(medidas(repartir(['aa', 'aa'], 18))).toEqual(['1x1', '1x1', '1x1', '1x1']);
    expect([ladoBloque(9, 13.9), ladoBloque(10, 17.9)]).toEqual([2, 2]);
  });

  it('la casilla suelta y la tira de 1 de ancho tambien llevan numero', () => {
    const suelta = repartir(['222', '212', '222']).filter((b) => b.numero === 1);
    expect(medidas(suelta)).toEqual(['1x1']);
    expect(medidas(repartir(['1111']))).toEqual(['3x1', '1x1']);
    expect(medidas(repartir(['1', '1', '1', '1']))).toEqual(['1x3', '1x1']);
  });

  it('con dos cifras prefiere lo ancho; con una, lo alto', () => {
    expect(medidas(repartir(['aaa', 'a..', 'a..']))[0]).toBe('3x1');
    expect(medidas(repartir(['111', '1..', '1..']))[0]).toBe('1x3');
  });

  it('una zona a medio pintar solo agrupa lo que falta', () => {
    const bloques = repartir(['111', '111', '111'], LEJOS, [0, 1, 2]);
    expect(medidas(bloques)).toEqual(['3x2']);
  });

  it('no junta el fin de una fila con el comienzo de la siguiente', () => {
    expect(medidas(repartir(['..1', '1..']))).toEqual(['1x1', '1x1']);
  });

  it('las casillas vacias y un dibujo sin pendientes no dan bloques', () => {
    expect(agrupar([0, 1], new Uint8Array(2), 2, LEJOS)).toEqual([]);
    expect(agrupar([], new Uint8Array([1]), 1, LEJOS)).toEqual([]);
  });

  it('cubre un dibujo de 48x48 con 24 colores muy mezclados', () => {
    const filas = Array.from({ length: 48 }, (_, y) =>
      Array.from({ length: 48 }, (_, x) => '123456789abcdefghijklmno'[(x * y) % 24]).join(''),
    );
    repartir(filas);
    repartir(filas, 16);
  });
});

describe('tamano de letra', () => {
  it('nunca desaparece ni se sale de su bloque', () => {
    for (let lado = LEJOS; lado <= 64; lado += 0.5) {
      for (const numero of [6, 24]) {
        const letra = tamanoLetra(numero, lado, lado);
        expect(letra).toBeGreaterThan(8);
        expect(letra * 0.705).toBeLessThan(lado);
      }
    }
  });

  it('un bloque se lee mucho mejor que una casilla', () => {
    expect(tamanoLetra(6, 3 * LEJOS, 3 * LEJOS)).toBeGreaterThan(15);
    expect(tamanoLetra(24, 3 * LEJOS, 3 * LEJOS)).toBeGreaterThan(12.5);
  });
});

describe('grises sin pintar', () => {
  const casiIguales = (total: number) =>
    Array.from({ length: total }, (_, i) => `#80${(128 + (i % 3)).toString(16)}80`);
  const variados = Array.from(
    { length: 24 },
    (_, i) => `#${((i * 7919 * 2027) % 0x1000000).toString(16).padStart(6, '0')}`,
  );

  it.each([
    ['5 colores', ['#4CAF50', '#C5E1A5', '#263238', '#FF9800', '#2E7D32'], 20],
    ['5 casi iguales', casiIguales(5), 20],
    ['24 colores', variados, 3],
    ['24 casi iguales', casiIguales(24), 3],
    ['un solo color', ['#000000'], 0],
  ])('%s: neutros, distintos y con el numero legible', (_, paleta, separacion) => {
    const grises = grisesDePaleta(paleta);
    expect(grises).toHaveLength(paleta.length);
    for (const gris of grises) {
      expect(gris).toMatch(/^#(..)\1\1$/);
      for (const { id } of TEMAS) {
        expect(contraste(gris, textoDeTema(id))).toBeGreaterThanOrEqual(4.5);
      }
    }
    const tonos = grises.map((gris) => parseInt(gris.slice(1, 3), 16)).sort((a, b) => a - b);
    for (let i = 1; i < tonos.length; i++) {
      expect(tonos[i]! - tonos[i - 1]!).toBeGreaterThanOrEqual(separacion);
    }
  });

  it('el color mas oscuro da el gris mas oscuro', () => {
    expect(grisesDePaleta(['#ffffff', '#000000', '#808080'])).toEqual([
      '#f4f4f4',
      '#9e9e9e',
      '#c9c9c9',
    ]);
  });

  it('una paleta vacia no da grises', () => {
    expect(grisesDePaleta([])).toEqual([]);
  });
});
