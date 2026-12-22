import { ALTO_CIFRA, anchoNumero } from '../logica/bloques';
import { colorNumero, grisesDePaleta, LINEA_CUADRICULA } from '../logica/colores';
import type { Dibujo } from '../logica/dibujo';
import { caracterANumero } from '../logica/numeros';
import { FUENTE } from './lienzo';
import { colorTema } from './tema';

export type Modo = 'pintado' | 'numerado';

/** Dibuja quieto un dibujo completo. `lado` es la resolucion del lado mayor. */
export function dibujarVista(
  lienzo: HTMLCanvasElement,
  dibujo: Dibujo,
  modo: Modo,
  lado: number,
  zona: number[] = [],
): void {
  const { ancho, alto, paleta, filas } = dibujo;
  const casilla = Math.max(4, Math.round(lado / Math.max(ancho, alto)));
  lienzo.width = ancho * casilla;
  lienzo.height = alto * casilla;
  const ctx = lienzo.getContext('2d')!;
  const linea = Math.max(1, Math.round(casilla / 24));
  ctx.textAlign = 'center';
  const grises = grisesDePaleta(paleta);
  const numeros = grises.map((gris) => colorNumero(gris));
  // Todos los numeros del mismo tamano, con una o dos cifras.
  const letra = casilla * 0.62;
  ctx.font = `800 ${letra}px ${FUENTE}, sans-serif`;

  filas.forEach((fila, y) =>
    [...fila].forEach((caracter, x) => {
      const numero = caracterANumero(caracter);
      if (numero === 0) return;
      const pintado = modo === 'pintado';
      const color = (pintado ? paleta : grises)[numero - 1]!;
      // La cuadricula, del mismo tono en todo el dibujo.
      ctx.fillStyle = LINEA_CUADRICULA;
      ctx.fillRect(x * casilla, y * casilla, casilla, casilla);
      ctx.fillStyle = color;
      const interior = casilla - 2 * linea;
      ctx.fillRect(x * casilla + linea, y * casilla + linea, interior, interior);
      if (pintado) return;
      ctx.fillStyle = numeros[numero - 1]!;
      const base = (y + 0.5) * casilla + (letra * ALTO_CIFRA) / 2;
      ctx.fillText(String(numero), (x + 0.5) * casilla, base, anchoNumero(numero, letra, casilla));
    }),
  );
  if (zona.length > 0) contornear(ctx, zona, ancho, casilla);
}

/** Borde claro y oscuro a la vez: se nota sobre cualquier color. */
function contornear(
  ctx: CanvasRenderingContext2D,
  zona: number[],
  ancho: number,
  casilla: number,
): void {
  const dentro = new Set(zona);
  ctx.beginPath();
  for (const indice of zona) {
    const columna = indice % ancho;
    const x = columna * casilla;
    const y = Math.floor(indice / ancho) * casilla;
    const borde = (falta: boolean, x0: number, y0: number, x1: number, y1: number): void => {
      if (!falta) return;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    };
    const [x2, y2] = [x + casilla, y + casilla];
    borde(!dentro.has(indice - ancho), x, y, x2, y);
    borde(!dentro.has(indice + ancho), x, y2, x2, y2);
    borde(columna === 0 || !dentro.has(indice - 1), x, y, x, y2);
    borde(columna === ancho - 1 || !dentro.has(indice + 1), x2, y, x2, y2);
  }
  ctx.lineCap = 'round';
  for (const [color, grosor] of [
    [colorTema('--texto'), 0.34],
    ['#ffffff', 0.14],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, casilla * grosor);
    ctx.stroke();
  }
}

export function crearMiniatura(dibujo: Dibujo): HTMLCanvasElement {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'miniatura';
  lienzo.setAttribute('aria-hidden', 'true');
  dibujarVista(lienzo, dibujo, 'pintado', 192);
  return lienzo;
}
