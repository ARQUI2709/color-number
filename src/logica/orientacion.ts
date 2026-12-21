import type { Punto } from './geometria';

/** Grados que se gira la app para quedar en vertical respecto al dispositivo. */
export type Giro = -90 | 0 | 90;

/**
 * Solo compensa cuando el dispositivo esta acostado. En un computador el angulo
 * es 0, asi que una ventana ancha no se gira.
 */
export function calcularGiro(ancho: number, alto: number, angulo: number): Giro {
  if (ancho <= alto) return 0;
  const normal = ((angulo % 360) + 360) % 360;
  if (normal === 90) return -90;
  if (normal === 270) return 90;
  return 0;
}

type Caja = { left: number; right: number; top: number; bottom: number };

/** Pasa un punto de la pantalla a coordenadas propias de un elemento girado. */
export function ubicarEnCaja(punto: Punto, caja: Caja, giro: Giro): Punto {
  if (giro === -90) return { x: caja.bottom - punto.y, y: punto.x - caja.left };
  if (giro === 90) return { x: punto.y - caja.top, y: caja.right - punto.x };
  return { x: punto.x - caja.left, y: punto.y - caja.top };
}
