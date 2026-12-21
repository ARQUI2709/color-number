import { canales, grisesDePaleta } from '../logica/colores';
import type { Dibujo } from '../logica/dibujo';
import { crearEstado } from '../logica/pintar';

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

  const colores = dibujo.paleta.map(canales);
  const grises = grisesDePaleta(dibujo.paleta).map(canales);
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
