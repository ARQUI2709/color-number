import { buscarPendientes, contarPendientes, type EstadoPintura } from './pintar';

export const ESPERA_GUIA_MS = 6000;
export const DURACION_AYUDA_MS = 4000;

export type Objetivo =
  { tipo: 'casillas'; indices: number[] } | { tipo: 'boton'; numero: number } | null;

/** Que debe brillar: las pendientes del numero elegido o, si no hay, un boton pendiente. */
export function buscarObjetivo(estado: EstadoPintura, elegido: number | null): Objetivo {
  const indices = elegido === null ? [] : buscarPendientes(estado, elegido);
  if (indices.length > 0) return { tipo: 'casillas', indices };
  const [numero] = contarPendientes(estado).keys();
  return numero === undefined ? null : { tipo: 'boton', numero };
}
