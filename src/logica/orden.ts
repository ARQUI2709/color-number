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

/** Una fecha danada cuenta como la mas antigua. */
function leerFecha(progreso: Progreso): number {
  return Date.parse(progreso.actualizado) || 0;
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
    const fecha = leerFecha(progreso);
    if (fecha > masReciente) {
      enCurso = dibujo;
      masReciente = fecha;
    }
  }
  return enCurso;
}

/**
 * Primero el dibujo en curso, luego los no terminados en el orden recibido y al final los
 * terminados, con el mas reciente de ultimo.
 */
export function ordenarGaleria(
  dibujos: readonly Dibujo[],
  progresos: ReadonlyMap<string, Progreso>,
): Dibujo[] {
  const enCurso = buscarEnCurso(dibujos, progresos);
  const pendientes: Dibujo[] = [];
  const terminados: { dibujo: Dibujo; fecha: number }[] = [];
  for (const dibujo of dibujos) {
    const progreso = progresoUtil(dibujo, progresos);
    if (progreso?.completado) terminados.push({ dibujo, fecha: leerFecha(progreso) });
    else if (dibujo !== enCurso) pendientes.push(dibujo);
  }
  terminados.sort((a, b) => a.fecha - b.fecha);
  return [...(enCurso ? [enCurso] : []), ...pendientes, ...terminados.map((t) => t.dibujo)];
}
