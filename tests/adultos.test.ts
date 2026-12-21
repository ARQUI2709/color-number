import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leerCreditos } from '../src/logica/creditos';
import { arrastrarRecorte, reducirTamano } from '../src/logica/recorte';
import { cambiarSuma, crearSuma, esCorrecta } from '../src/logica/suma';

describe('suma de la zona de adultos', () => {
  it('siempre tiene dos sumandos de dos cifras y lleva', () => {
    for (const azar of [Math.random, () => 0, () => 0.999999]) {
      for (let i = 0; i < 200; i++) {
        const { a, b } = crearSuma(azar);
        expect(Math.min(a, b)).toBeGreaterThanOrEqual(11);
        expect(Math.max(a, b)).toBeLessThanOrEqual(49);
        expect((a % 10) + (b % 10)).toBeGreaterThan(10);
      }
    }
  });

  it('al fallar cambia aunque el azar repita', () => {
    for (const azar of [() => 0, () => 0.999999]) {
      const anterior = crearSuma(azar);
      const nueva = cambiarSuma(anterior, azar);
      expect(nueva).not.toEqual(anterior);
      expect(nueva.a).toBeGreaterThanOrEqual(11);
      expect(nueva.a).toBeLessThanOrEqual(49);
    }
  });

  it('acepta solo el resultado exacto', () => {
    const suma = { a: 17, b: 25 };
    expect(esCorrecta(suma, '42')).toBe(true);
    for (const mala of ['41', '43', '', ' ', '4 2', '-42', '42.0', 'abc']) {
      expect(esCorrecta(suma, mala)).toBe(false);
    }
  });
});

describe('reducir la imagen', () => {
  it('limita el lado mayor sin deformar', () => {
    expect(reducirTamano({ ancho: 4096, alto: 2048 }, 1024)).toEqual({ ancho: 1024, alto: 512 });
  });

  it('no amplia ni toca el limite exacto', () => {
    expect(reducirTamano({ ancho: 16, alto: 16 }, 1024)).toEqual({ ancho: 16, alto: 16 });
    expect(reducirTamano({ ancho: 1024, alto: 10 }, 1024)).toEqual({ ancho: 1024, alto: 10 });
  });

  it('una imagen larguisima conserva al menos un pixel', () => {
    expect(reducirTamano({ ancho: 9000, alto: 1 }, 1024)).toEqual({ ancho: 1024, alto: 1 });
  });
});

describe('recorte', () => {
  const imagen = { ancho: 200, alto: 100 };
  const inicial = { x: 50, y: 20, ancho: 100, alto: 60 };

  it('mueve sin cambiar el tamano y se detiene en los bordes', () => {
    expect(arrastrarRecorte(inicial, 'mover', 10, -5, imagen, 20)).toEqual({
      ...inicial,
      x: 60,
      y: 15,
    });
    expect(arrastrarRecorte(inicial, 'mover', 999, 999, imagen, 20)).toEqual({
      ...inicial,
      x: 100,
      y: 40,
    });
    expect(arrastrarRecorte(inicial, 'mover', -999, -999, imagen, 20)).toMatchObject({
      x: 0,
      y: 0,
    });
  });

  it('cada esquina deja quieta la opuesta', () => {
    expect(arrastrarRecorte(inicial, 'no', 10, 10, imagen, 20)).toEqual({
      x: 60,
      y: 30,
      ancho: 90,
      alto: 50,
    });
    expect(arrastrarRecorte(inicial, 'ne', 10, 10, imagen, 20)).toEqual({
      x: 50,
      y: 30,
      ancho: 110,
      alto: 50,
    });
    expect(arrastrarRecorte(inicial, 'so', 10, 10, imagen, 20)).toEqual({
      x: 60,
      y: 20,
      ancho: 90,
      alto: 70,
    });
    expect(arrastrarRecorte(inicial, 'se', 10, 10, imagen, 20)).toEqual({
      x: 50,
      y: 20,
      ancho: 110,
      alto: 70,
    });
  });

  it('no baja del minimo ni se voltea', () => {
    expect(arrastrarRecorte(inicial, 'se', -999, -999, imagen, 20)).toEqual({
      x: 50,
      y: 20,
      ancho: 20,
      alto: 20,
    });
    expect(arrastrarRecorte(inicial, 'no', 999, 999, imagen, 20)).toEqual({
      x: 130,
      y: 60,
      ancho: 20,
      alto: 20,
    });
  });

  it('una imagen menor que el minimo se queda completa', () => {
    const chica = { ancho: 8, alto: 8 };
    const todo = { x: 0, y: 0, ancho: 8, alto: 8 };
    expect(arrastrarRecorte(todo, 'se', -5, -5, chica, 20)).toEqual(todo);
  });
});

describe('creditos', () => {
  it('lee CREDITOS.md completo y sin marcas', () => {
    const filas = leerCreditos(readFileSync('CREDITOS.md', 'utf8'));
    expect(filas.length).toBeGreaterThanOrEqual(3);
    expect(filas[0]!.join(' ')).toContain('Nunito (https://github.com/googlefonts/nunito)');
    expect(filas.flat().join('')).not.toMatch(/[`\]|]/);
  });

  it('no repite un enlace cuyo texto es la direccion', () => {
    expect(leerCreditos('| A | B |\n| --- | :-: |\n| [https://x.y](https://x.y) | z |')).toEqual([
      ['https://x.y', 'z'],
    ]);
  });

  it('sin tablas no devuelve nada', () => {
    expect(leerCreditos('# Créditos\n\ntexto | suelto')).toEqual([]);
  });
});
