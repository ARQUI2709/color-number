import type { Progreso } from '../datos/progreso';
import type { Dibujo } from './dibujo';

/** El progreso del dibujo, o undefined si es de otra version o no calza con la cuadricula. */
export function progresoUtil(
  dibujo: Dibujo,
  progresos: ReadonlyMap<string, Progreso>,
): Progreso | undefined {
  const progreso = progresos.get(dibujo.id);
  const sirve =
    progreso?.version === dibujo.version && progreso.pintadas.length === dibujo.ancho * dibujo.alto;
  return sirve ? progreso : undefined;
}

/** El dibujo empezado y sin completar que se pinto mas recientemente. */
export function buscarEnCurso(
  dibujos: readonly Dibujo[],
  progresos: ReadonlyMap<string, Progreso>,
): Dibujo | undefined {
  let enCurso: Dibujo | undefined;
  let masReciente = -Infinity;
  for (const dibujo of dibujos) {
    const progreso = progresoUtil(dibujo, progresos);
    if (!progreso || progreso.completado || !progreso.pintadas.includes(1)) continue;
    // Una fecha danada cuenta como la mas antigua, pero el dibujo sigue en curso.
    const fecha = Date.parse(progreso.actualizado) || 0;
    if (fecha > masReciente) {
      enCurso = dibujo;
      masReciente = fecha;
    }
  }
  return enCurso;
}

/** Primero el dibujo en curso; el resto conserva el orden recibido. */
export function ordenarGaleria(
  dibujos: readonly Dibujo[],
  progresos: ReadonlyMap<string, Progreso>,
): Dibujo[] {
  const enCurso = buscarEnCurso(dibujos, progresos);
  return enCurso ? [enCurso, ...dibujos.filter((d) => d !== enCurso)] : [...dibujos];
}
