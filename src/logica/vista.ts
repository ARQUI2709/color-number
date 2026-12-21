import { distancia, puntoMedio, type Punto } from './geometria';

/** Posicion del dibujo en el lienzo: esquina superior izquierda y pixeles por casilla. */
export interface Vista extends Punto {
  escala: number;
}

export interface Tamano {
  ancho: number;
  alto: number;
}

/** Aire alrededor del dibujo; mayor que el pincel, para no pintar desde los botones. */
export const MARGEN = 16;
const CASILLA_AMPLIADA = 64;

function escalaMinima(area: Tamano, dibujo: Tamano): number {
  return Math.max(
    1,
    Math.min((area.ancho - 2 * MARGEN) / dibujo.ancho, (area.alto - 2 * MARGEN) / dibujo.alto),
  );
}

function limitarEje(posicion: number, area: number, largo: number): number {
  if (largo + 2 * MARGEN <= area) return (area - largo) / 2;
  return Math.min(MARGEN, Math.max(area - MARGEN - largo, posicion));
}

export function limitarVista(vista: Vista, area: Tamano, dibujo: Tamano): Vista {
  const minima = escalaMinima(area, dibujo);
  const escala = Math.min(Math.max(vista.escala, minima), Math.max(CASILLA_AMPLIADA, minima * 2));
  return {
    escala,
    x: limitarEje(vista.x, area.ancho, dibujo.ancho * escala),
    y: limitarEje(vista.y, area.alto, dibujo.alto * escala),
  };
}

/** Dibujo completo y centrado. */
export function ajustarVista(area: Tamano, dibujo: Tamano): Vista {
  return limitarVista({ escala: 0, x: 0, y: 0 }, area, dibujo);
}

/** Mueve y amplia para que lo que estaba bajo los dos dedos siga bajo ellos. */
export function aplicarPellizco(
  vista: Vista,
  antes: [Punto, Punto],
  ahora: [Punto, Punto],
  area: Tamano,
  dibujo: Tamano,
): Vista {
  const separacion = distancia(...antes);
  const factor = separacion === 0 ? 1 : distancia(...ahora) / separacion;
  const { escala } = limitarVista({ ...vista, escala: vista.escala * factor }, area, dibujo);
  const centroAntes = puntoMedio(...antes);
  const centroAhora = puntoMedio(...ahora);
  const razon = escala / vista.escala;
  return limitarVista(
    {
      escala,
      x: centroAhora.x - (centroAntes.x - vista.x) * razon,
      y: centroAhora.y - (centroAntes.y - vista.y) * razon,
    },
    area,
    dibujo,
  );
}

export function aCasillas(punto: Punto, vista: Vista): Punto {
  return { x: (punto.x - vista.x) / vista.escala, y: (punto.y - vista.y) / vista.escala };
}

/** Si la casilla alcanza para leer su propio numero; si no, se agrupa con las vecinas. */
export function numeroLegible(numero: number, escala: number): boolean {
  return escala >= (numero < 10 ? 14 : 18);
}
