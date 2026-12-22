import { describe, expect, it } from 'vitest';
import {
  agrupar,
  ALTO_CIFRA,
  anchoNumero,
  cabeNumero,
  casillasDe,
  ladoBloque,
  letraDelDibujo,
} from '../src/logica/bloques';
import { colorNumero, contraste, grisesDePaleta } from '../src/logica/colores';
import { crearEstado } from '../src/logica/pintar';
import { mini } from './ayudas';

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
  it('nunca desaparece y cabe en el bloque mas pequeno de su escala', () => {
    for (let escala = LEJOS; escala <= 64; escala += 0.25) {
      const letra = letraDelDibujo(escala);
      const lado = ladoBloque(1, escala) * escala;
      expect(letra).toBeGreaterThanOrEqual(12.9);
      expect(letra * ALTO_CIFRA).toBeLessThan(lado);
    }
  });

  it('crece al ampliar mientras cada casilla lleva su numero', () => {
    expect(letraDelDibujo(30)).toBeGreaterThan(letraDelDibujo(20));
    expect(letraDelDibujo(64)).toBeGreaterThan(letraDelDibujo(30));
  });

  it('dos cifras se estrechan para caber, una no', () => {
    const letra = letraDelDibujo(14);
    expect(anchoNumero(7, letra, 100)).toBeCloseTo(letra * 0.6);
    expect(anchoNumero(24, letra, 100)).toBeCloseTo(letra * 1.2);
    expect(anchoNumero(24, letra, 14)).toBeLessThanOrEqual(14);
    expect(anchoNumero(24, letra, 14)).toBeGreaterThanOrEqual(letra * 1.2 * 0.65 - 1e-9);
    // Una cifra no se estrecha aunque el sitio sea angosto.
    expect(anchoNumero(7, letra, 5)).toBeCloseTo(letra * 0.6);
  });
});

describe('numero en un trozo', () => {
  it('cabe en cualquier bloque normal de su escala', () => {
    for (let escala = LEJOS; escala <= 64; escala += 0.25) {
      const letra = letraDelDibujo(escala);
      for (const numero of [6, 24]) {
        const lado = ladoBloque(numero, escala) * escala - 2;
        expect(cabeNumero(numero, letra, lado, lado)).toBe(true);
      }
    }
  });

  it('un trozo de una casilla, de lejos, se queda sin numero en vez de achicarlo', () => {
    const letra = letraDelDibujo(LEJOS);
    expect(cabeNumero(6, letra, LEJOS, LEJOS)).toBe(false);
    expect(cabeNumero(6, letra, 3 * LEJOS, LEJOS)).toBe(false);
    expect(cabeNumero(6, letra, 2 * LEJOS, 2 * LEJOS)).toBe(true);
    // Una cifra en una tira angosta no cabe sin estrecharse: se queda sin numero.
    expect(cabeNumero(6, letra, letra * 0.6 - 1, 2 * LEJOS)).toBe(false);
    expect(cabeNumero(6, letra, letra * 0.6, 2 * LEJOS)).toBe(true);
  });
});

describe('color del numero', () => {
  const tono = (hex: string) => parseInt(hex.slice(1, 3), 16);

  it.each(['#9e9e9e', '#c9c9c9', '#f4f4f4'])(
    'sobre %s: mas oscuro que su gris y se lee',
    (gris) => {
      const normal = colorNumero(gris);
      const elegido = colorNumero(gris, true);
      expect(normal).toMatch(/^#(..)\1\1$/);
      expect(tono(normal)).toBeLessThan(tono(gris));
      expect(contraste(gris, normal)).toBeGreaterThanOrEqual(3);
      // Un par de tonos, no negro: se nota cuando esta elegido.
      expect(contraste(gris, normal)).toBeLessThan(4.5);
      expect(tono(elegido)).toBeLessThan(tono(normal));
      expect(contraste(gris, elegido)).toBeGreaterThanOrEqual(5);
    },
  );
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
      expect(contraste(gris, colorNumero(gris))).toBeGreaterThanOrEqual(3);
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
