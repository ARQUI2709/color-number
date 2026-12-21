export interface Punto {
  x: number;
  y: number;
}

/** Tolerancia para que el limite exacto cuente como alcanzado pese al redondeo. */
const TOLERANCIA = 1e-9;

export function distancia(a: Punto, b: Punto): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function puntoMedio(a: Punto, b: Punto): Punto {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Parte del segmento que queda dentro del rectangulo, o null si no lo toca. */
export function recortarSegmento(
  desde: Punto,
  hasta: Punto,
  izquierda: number,
  arriba: number,
  derecha: number,
  abajo: number,
): [Punto, Punto] | null {
  const dx = hasta.x - desde.x;
  const dy = hasta.y - desde.y;
  let entrada = 0;
  let salida = 1;
  const bordes: [number, number][] = [
    [-dx, desde.x - izquierda],
    [dx, derecha - desde.x],
    [-dy, desde.y - arriba],
    [dy, abajo - desde.y],
  ];
  for (const [direccion, margen] of bordes) {
    if (direccion === 0) {
      if (margen < 0) return null;
      continue;
    }
    const t = margen / direccion;
    if (direccion < 0) entrada = Math.max(entrada, t);
    else salida = Math.min(salida, t);
    if (entrada > salida) return null;
  }
  const en = (t: number): Punto => ({ x: desde.x + dx * t, y: desde.y + dy * t });
  return [en(entrada), en(salida)];
}

function distanciaPuntoSegmento(p: Punto, desde: Punto, hasta: Punto): number {
  const dx = hasta.x - desde.x;
  const dy = hasta.y - desde.y;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 === 0 ? 0 : ((p.x - desde.x) * dx + (p.y - desde.y) * dy) / largo2;
  const limitado = Math.min(1, Math.max(0, t));
  return distancia(p, { x: desde.x + dx * limitado, y: desde.y + dy * limitado });
}

function distanciaPuntoCasilla(p: Punto, x: number, y: number): number {
  return Math.hypot(Math.max(x - p.x, 0, p.x - x - 1), Math.max(y - p.y, 0, p.y - y - 1));
}

/** Indica si el trazo pasa a `radio` o menos del borde de la casilla (x, y), que mide 1x1. */
export function trazoAlcanzaCasilla(
  desde: Punto,
  hasta: Punto,
  x: number,
  y: number,
  radio: number,
): boolean {
  if (recortarSegmento(desde, hasta, x, y, x + 1, y + 1)) return true;
  const minima = Math.min(
    distanciaPuntoCasilla(desde, x, y),
    distanciaPuntoCasilla(hasta, x, y),
    distanciaPuntoSegmento({ x, y }, desde, hasta),
    distanciaPuntoSegmento({ x: x + 1, y }, desde, hasta),
    distanciaPuntoSegmento({ x, y: y + 1 }, desde, hasta),
    distanciaPuntoSegmento({ x: x + 1, y: y + 1 }, desde, hasta),
  );
  return minima <= radio + TOLERANCIA;
}
