import type { Dibujo } from '../logica/dibujo';
import { crearEstado } from '../logica/pintar';

type Color = [number, number, number];

function aColor(hex: string): Color {
  const valor = parseInt(hex.slice(1), 16);
  return [valor >> 16, (valor >> 8) & 255, valor & 255];
}

/** Gris medio segun la claridad del color: sin pintar, la figura ya se reconoce. */
function aGris([r, g, b]: Color): Color {
  const gris = Math.round(120 + 0.33 * (0.299 * r + 0.587 * g + 0.114 * b));
  return [gris, gris, gris];
}

/**
 * Un pixel por casilla: CSS lo amplia sin suavizar. Asi muchas miniaturas ocupan
 * poca memoria, que en iOS es limitada para canvas.
 */
export function crearMiniatura(dibujo: Dibujo, pintadas?: Uint8Array): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = dibujo.ancho;
  canvas.height = dibujo.alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const colores = dibujo.paleta.map(aColor);
  const grises = colores.map(aGris);
  const imagen = ctx.createImageData(dibujo.ancho, dibujo.alto);
  crearEstado(dibujo).numeros.forEach((numero, i) => {
    if (numero === 0) return;
    const color = (pintadas?.[i] === 1 ? colores : grises)[numero - 1]!;
    imagen.data.set([...color, 255], i * 4);
  });
  ctx.putImageData(imagen, 0, 0);
  return canvas;
}

/** Cada casilla ocupa pixeles fisicos enteros: todas quedan iguales y nitidas. */
export function ajustarMiniatura(canvas: HTMLCanvasElement, lado: number): void {
  const densidad = window.devicePixelRatio || 1;
  const casilla = Math.max(
    1,
    Math.floor((lado * densidad) / Math.max(canvas.width, canvas.height)),
  );
  canvas.style.width = `${(canvas.width * casilla) / densidad}px`;
  canvas.style.height = `${(canvas.height * casilla) / densidad}px`;
}
