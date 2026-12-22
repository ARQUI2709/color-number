import { readFileSync } from 'node:fs';
import { leerDibujo, type Dibujo } from '../src/logica/dibujo';

export function leerJson(ruta: string): Record<string, unknown> {
  return JSON.parse(readFileSync(ruta, 'utf8')) as Record<string, unknown>;
}

export const RUTA_DINO = 'public/dibujos/dino-verde.json';

export function dino(): Dibujo {
  return leerDibujo(leerJson(RUTA_DINO));
}

/** Dibujo sin validar, para probar el pintado con cuadriculas pequenas. */
export function mini(...filas: string[]): Dibujo {
  return { ...dino(), ancho: filas[0]!.length, alto: filas.length, filas };
}
