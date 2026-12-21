import { describe, expect, it } from 'vitest';
import { contraste, textoSobre } from '../src/logica/colores';
import { Gestos } from '../src/logica/gestos';
import { buscarObjetivo } from '../src/logica/guia';
import { calcularGiro, ubicarEnCaja } from '../src/logica/orientacion';
import { disenarPaleta, medirBotones } from '../src/logica/paleta';
import { crearEstado } from '../src/logica/pintar';
import { ajustarVista, aplicarPellizco, MARGEN, numeroLegible } from '../src/logica/vista';
import { mini } from './ayudas';

const p = (x: number, y: number) => ({ x, y });
const tipos = (acciones: { tipo: string }[]) => acciones.map((a) => a.tipo);

describe('gestos', () => {
  it('un dedo pinta desde el ultimo punto', () => {
    const gestos = new Gestos();
    gestos.abajo(1, p(0, 0), true);
    expect(gestos.mover(1, p(5, 0))).toEqual([{ tipo: 'trazo', desde: p(0, 0), hasta: p(5, 0) }]);
    expect(tipos(gestos.arriba(1))).toEqual(['finTrazo']);
  });

  it('el segundo dedo termina el trazo y empieza el pellizco', () => {
    const gestos = new Gestos();
    gestos.abajo(1, p(0, 0), true);
    expect(tipos(gestos.abajo(2, p(10, 0), true))).toEqual(['finTrazo']);
    expect(gestos.mover(2, p(20, 0))).toEqual([
      { tipo: 'pellizco', antes: [p(0, 0), p(10, 0)], ahora: [p(0, 0), p(20, 0)] },
    ]);
  });

  it('tras el pellizco, el dedo que queda no hace nada hasta levantarse', () => {
    const gestos = new Gestos();
    gestos.abajo(1, p(0, 0), true);
    gestos.abajo(2, p(10, 0), true);
    gestos.arriba(2);
    expect(gestos.mover(1, p(50, 50))).toEqual([]);
    expect(gestos.arriba(1)).toEqual([]);
    expect(tipos(gestos.abajo(3, p(1, 1), true))).toEqual(['trazo']);
  });

  it('un tercer dedo no cambia el pellizco', () => {
    const gestos = new Gestos();
    gestos.abajo(1, p(0, 0), true);
    gestos.abajo(2, p(10, 0), true);
    expect(gestos.abajo(3, p(99, 99), true)).toEqual([]);
    expect(gestos.mover(3, p(50, 50))).toEqual([]);
    gestos.arriba(1);
    expect(gestos.mover(3, p(0, 0))).toEqual([]);
  });

  it('un dedo apoyado en los botones no impide pintar', () => {
    const gestos = new Gestos();
    gestos.abajo(1, p(0, 500), false);
    expect(tipos(gestos.abajo(2, p(10, 0), true))).toEqual(['finTrazo', 'trazo']);
    expect(gestos.arriba(1)).toEqual([]);
    expect(tipos(gestos.mover(2, p(20, 0)))).toEqual(['trazo']);
  });
});

describe('vista', () => {
  const area = { ancho: 390, alto: 600 };
  const dibujo = { ancho: 12, alto: 12 };
  const inicial = ajustarVista(area, dibujo);

  it('muestra el dibujo completo y centrado', () => {
    expect(inicial.escala).toBeCloseTo((390 - 2 * MARGEN) / 12);
    expect(inicial.x).toBeCloseTo(MARGEN);
    expect(inicial.y).toBeCloseTo((600 - 358) / 2);
  });

  it('no se aleja mas que el dibujo completo', () => {
    const vista = aplicarPellizco(inicial, [p(0, 0), p(300, 0)], [p(0, 0), p(10, 0)], area, dibujo);
    expect(vista.escala).toBeCloseTo(inicial.escala);
    expect(vista.x).toBeCloseTo(inicial.x);
    expect(vista.y).toBeCloseTo(inicial.y);
  });

  it('ampliado, no sale de la vista al moverlo lejos', () => {
    const grande = aplicarPellizco(
      inicial,
      [p(100, 300), p(200, 300)],
      [p(0, 300), p(300, 300)],
      area,
      dibujo,
    );
    expect(grande.escala).toBe(64);
    const mover = (lejos: number) =>
      aplicarPellizco(
        grande,
        [p(0, 0), p(10, 0)],
        [p(lejos, lejos), p(lejos + 10, lejos)],
        area,
        dibujo,
      );
    expect([mover(9000).x, mover(9000).y]).toEqual([MARGEN, MARGEN]);
    expect(mover(-9000).x + 12 * 64).toBe(390 - MARGEN);
    expect(mover(-9000).y + 12 * 64).toBe(600 - MARGEN);
  });

  it('cada casilla lleva su numero desde 14 px, y el de dos cifras desde 18 px', () => {
    expect([numeroLegible(9, 14), numeroLegible(9, 13.9)]).toEqual([true, false]);
    expect([numeroLegible(10, 18), numeroLegible(10, 17.9)]).toEqual([true, false]);
  });
});

describe('guia', () => {
  it('senala casillas del numero elegido o un boton pendiente', () => {
    const estado = crearEstado(mini('121'));
    expect(buscarObjetivo(estado, 1)).toEqual({ tipo: 'casillas', indices: [0, 2] });
    expect(buscarObjetivo(estado, null)).toEqual({ tipo: 'boton', numero: 1 });
    estado.pintadas.set([1, 0, 1]);
    expect(buscarObjetivo(estado, 1)).toEqual({ tipo: 'boton', numero: 2 });
    estado.pintadas.fill(1);
    expect(buscarObjetivo(estado, 1)).toBeNull();
  });
});

describe('siempre en vertical', () => {
  it.each([
    ['vertical', 390, 844, 0, 0],
    ['acostado a la izquierda', 844, 390, 90, -90],
    ['acostado a la derecha', 844, 390, 270, 90],
    ['acostado a la derecha en Safari antiguo', 844, 390, -90, 90],
    ['ventana ancha de computador', 1280, 720, 0, 0],
    ['cuadrada, justo en el limite', 600, 600, 90, 0],
    ['tableta que nace acostada, en vertical', 800, 1280, 90, 0],
  ])('%s', (_, ancho, alto, angulo, giro) => {
    expect(calcularGiro(ancho, alto, angulo)).toBe(giro);
  });

  it('ubica el dedo dentro del lienzo girado', () => {
    const caja = { left: 100, right: 500, top: 20, bottom: 320 };
    expect(ubicarEnCaja(p(110, 25), caja, 0)).toEqual(p(10, 5));
    expect(ubicarEnCaja(p(110, 25), caja, -90)).toEqual(p(295, 10));
    expect(ubicarEnCaja(p(110, 25), caja, 90)).toEqual(p(5, 390));
  });
});

describe('paleta', () => {
  it.each([
    ['iPhone vertical', 5, 374, 295],
    ['iPhone vertical', 24, 374, 295],
    ['iPad', 24, 752, 358],
  ])('%s con %i colores cabe con botones de 48 px o mas', (_, total, largo, fondo) => {
    const { tamano, porFila, filas } = disenarPaleta(total, largo, fondo);
    expect(tamano).toBeGreaterThanOrEqual(48);
    expect(porFila * filas).toBeGreaterThanOrEqual(total);
    expect(medirBotones(porFila, tamano)).toBeLessThanOrEqual(largo);
    expect(medirBotones(filas, tamano)).toBeLessThanOrEqual(fondo);
  });

  it('con pocos colores los botones miden 64 px o mas', () => {
    expect(disenarPaleta(10, 374, 295).tamano).toBeGreaterThanOrEqual(64);
  });
});

it('el numero del boton se lee sobre cualquier color', () => {
  for (const fondo of ['#4CAF50', '#C5E1A5', '#263238', '#FF9800', '#2E7D32', '#808080']) {
    expect(contraste(fondo, textoSobre(fondo))).toBeGreaterThan(3);
  }
});
