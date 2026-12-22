import { describe, expect, it } from 'vitest';
import { ALTO_CIFRA, anchoNumero, huecoDeCasilla, letraDeCasilla } from '../src/logica/bloques';
import {
  colorNumero,
  colorNumeroApagado,
  coloresDeCasillas,
  contraste,
  grisesDePaleta,
} from '../src/logica/colores';

/** Un iPhone con el dibujo de 48 casillas completo. */
const LEJOS = 358 / 48;
/** De la escala minima de la vista (1 px por casilla) a la casilla ampliada (64 px). */
const ESCALAS = Array.from({ length: 64 * 8 }, (_, i) => 1 + i / 8);
/** Lo que mide el numero dibujado: alto de las cifras y ancho tras estrecharlo. */
function medidas(numero: number, escala: number) {
  const letra = letraDeCasilla(escala);
  const natural = letra * 0.6 * String(numero).length;
  const ancho = Math.min(natural, anchoNumero(numero, letra, huecoDeCasilla(escala)));
  return { letra, alto: letra * ALTO_CIFRA, ancho, natural };
}

describe('un numero en cada casilla', () => {
  it.each([1, 9, 10, 24])('el %i cabe dentro de su casilla a cualquier escala', (numero) => {
    for (const escala of ESCALAS) {
      const { alto, ancho } = medidas(numero, escala);
      // Con la cuadricula de los dos lados (un pixel por lado como mucho), sin tocarla.
      const hueco = huecoDeCasilla(escala);
      expect(hueco).toBeLessThanOrEqual(escala);
      expect(hueco).toBeGreaterThanOrEqual(escala * 0.6);
      expect(alto).toBeLessThan(hueco);
      expect(ancho).toBeLessThan(hueco);
      expect(ancho).toBeGreaterThan(0);
    }
  });

  it('todos los numeros miden lo mismo de alto a una escala', () => {
    for (const escala of [LEJOS, 10, 14, 20, 64]) {
      const altos = [1, 7, 10, 24].map((numero) => medidas(numero, escala).alto);
      expect(new Set(altos).size).toBe(1);
    }
  });

  it('una cifra nunca se estrecha', () => {
    for (const escala of ESCALAS) {
      const { ancho, natural } = medidas(7, escala);
      expect(ancho).toBe(natural);
    }
  });

  it('dos cifras se estrechan solo lo justo para caber', () => {
    for (const escala of ESCALAS) {
      const { ancho, natural } = medidas(24, escala);
      expect(ancho).toBeGreaterThanOrEqual(natural * 0.65 - 1e-9);
    }
    const letra = letraDeCasilla(64);
    expect(anchoNumero(24, letra, 100)).toBeCloseTo(letra * 1.2);
    expect(anchoNumero(24, letra, 30)).toBeCloseTo(30 * 0.86);
    expect(anchoNumero(7, letra, 5)).toBeCloseTo(letra * 0.6);
  });

  it('de cerca se lee comodo y crece con el zoom', () => {
    expect(letraDeCasilla(14)).toBeGreaterThanOrEqual(12.9);
    expect(letraDeCasilla(30)).toBeGreaterThan(letraDeCasilla(20));
    expect(letraDeCasilla(64)).toBeGreaterThan(letraDeCasilla(30));
    expect(letraDeCasilla(64)).toBeCloseTo(64 * 0.68);
  });

  it('de muy lejos se achica pero no desaparece', () => {
    let anterior = 0;
    for (const escala of ESCALAS) {
      const letra = letraDeCasilla(escala);
      expect(letra).toBeGreaterThan(0);
      expect(letra).toBeGreaterThanOrEqual(anterior);
      anterior = letra;
    }
    // El iPhone con un dibujo de 48x48: casillas de 7,5 px y letra de unos 6 px.
    expect(letraDeCasilla(LEJOS)).toBeGreaterThan(5.5);
    expect(letraDeCasilla(1)).toBeLessThan(1);
  });
});

describe('color del numero', () => {
  const tono = (hex: string) => parseInt(hex.slice(1, 3), 16);

  it.each(['#9e9e9e', '#c9c9c9', '#f4f4f4'])(
    'sobre %s: mas oscuro que su gris y se lee',
    (gris) => {
      const normal = colorNumero(gris);
      expect(normal).toMatch(/^#(..)\1\1$/);
      expect(tono(normal)).toBeLessThan(tono(gris));
      expect(contraste(gris, normal)).toBeGreaterThanOrEqual(3);
      // Un par de tonos, no negro: se nota cuando esta elegido.
      expect(contraste(gris, normal)).toBeLessThan(4.5);
    },
  );
});

describe('colores con un color elegido', () => {
  const tono = (hex: string) => parseInt(hex.slice(1, 3), 16);
  /** El dino verde: dos verdes, uno claro, casi negro y naranja. */
  const paleta = ['#4CAF50', '#C5E1A5', '#263238', '#FF9800', '#2E7D32'];

  it('sin color elegido: gris de cada numero, numero algo mas oscuro y su color al pintar', () => {
    const colores = coloresDeCasillas(paleta, null);
    const gris = grisesDePaleta(paleta);
    expect(colores.sinPintar).toEqual(gris);
    expect(colores.numeros).toEqual(gris.map((g) => colorNumero(g)));
    expect(colores.pintadas).toEqual(paleta);
  });

  it.each([1, 2, 3, 4, 5])(
    'con el %i elegido: su numero en negro, los demas aclarados y los fondos igual',
    (elegido) => {
      const normal = coloresDeCasillas(paleta, null);
      const colores = coloresDeCasillas(paleta, elegido);
      const i = elegido - 1;
      expect(colores.sinPintar).toEqual(normal.sinPintar);
      expect(colores.pintadas).toEqual(normal.pintadas);
      expect(colores.numeros[i]).toBe('#000000');
      expect(contraste(colores.sinPintar[i]!, '#000000')).toBeGreaterThanOrEqual(7);
      paleta.forEach((_, otro) => {
        if (otro === i) return;
        const gris = colores.sinPintar[otro]!;
        const numero = colores.numeros[otro]!;
        // Mas claro que sin elegir, casi del tono de su casilla, pero aun se adivina.
        expect(numero).toBe(colorNumeroApagado(gris));
        expect(tono(numero)).toBeGreaterThan(tono(normal.numeros[otro]!));
        expect(tono(numero)).toBeLessThan(tono(gris));
        expect(contraste(gris, numero)).toBeLessThan(1.5);
        expect(contraste(gris, numero)).toBeGreaterThan(1.2);
      });
    },
  );

  it('volver a sin elegir deja todo como al principio', () => {
    coloresDeCasillas(paleta, 3);
    expect(coloresDeCasillas(paleta, null)).toEqual(coloresDeCasillas(paleta, null));
  });

  it.each(['#9e9e9e', '#c9c9c9', '#f4f4f4'])(
    'sobre %s el numero de otro color se aclara casi hasta el fondo',
    (gris) => {
      const apagado = colorNumeroApagado(gris);
      expect(apagado).toMatch(/^#(..)\1\1$/);
      expect(tono(apagado)).toBeGreaterThan(tono(colorNumero(gris)));
      expect(tono(apagado)).toBeLessThan(tono(gris));
      expect(contraste(gris, apagado)).toBeLessThan(1.5);
    },
  );

  it.each([
    ['blanco', ['#FFFFFF', '#FFF8E1', '#212121', '#E53935']],
    ['crema', ['#FFF8E1', '#5D4037', '#8D6E63', '#E53935']],
  ])('un color %s elegido tambien destaca', (_, colores) => {
    const resultado = coloresDeCasillas(colores, 1);
    const fondo = resultado.sinPintar[0]!;
    // Su gris es de los mas claros y no cambia: el numero negro se lee de sobra.
    expect(fondo).toBe(grisesDePaleta(colores)[0]);
    expect(resultado.numeros[0]).toBe('#000000');
    expect(contraste(fondo, resultado.numeros[0]!)).toBeGreaterThanOrEqual(15);
    // Los demas numeros quedan muy por debajo del elegido.
    resultado.sinPintar.slice(1).forEach((gris, k) => {
      expect(contraste(gris, resultado.numeros[k + 1]!)).toBeLessThan(1.5);
    });
    // Pintado conserva su color, aunque sea blanco.
    expect(resultado.pintadas[0]).toBe(colores[0]);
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
