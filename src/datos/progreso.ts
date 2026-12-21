import type { Dibujo } from '../logica/dibujo';
import { estaCompleto, type EstadoPintura } from '../logica/pintar';
import { sirvePara } from '../logica/respaldo';
import { conBase, intentarEscribir, porGuardar } from './base';

export interface Progreso {
  dibujoId: string;
  version: number;
  /** Una posicion por casilla: 0 o 1. */
  pintadas: Uint8Array;
  completado: boolean;
  /** Fecha ISO. */
  actualizado: string;
}

/** Lo que falta por guardar manda sobre lo leido. Se copia: quien lo reciba puede pintar encima. */
function conCambios(guardados: Progreso[]): Map<string, Progreso> {
  const progresos = new Map(guardados.map((progreso) => [progreso.dibujoId, progreso]));
  for (const [id, progreso] of porGuardar.progreso) {
    if (progreso) progresos.set(id, { ...progreso, pintadas: progreso.pintadas.slice() });
    else progresos.delete(id);
  }
  return progresos;
}

/** null si no hay progreso o si es de otra version del dibujo. Nunca rechaza. */
export async function leerProgreso(dibujo: Dibujo): Promise<Progreso | null> {
  let guardado: Progreso | undefined;
  try {
    guardado = await conBase((base) => base.get('progreso', dibujo.id));
  } catch (error) {
    console.warn('No se pudo leer el progreso', error);
  }
  const progreso = conCambios(guardado ? [guardado] : []).get(dibujo.id);
  return progreso && sirvePara(progreso, dibujo) ? progreso : null;
}

/** Como `leerTodoProgreso`, pero rechaza si la base no se puede leer. */
export async function leerTodoProgresoOFallar(): Promise<Map<string, Progreso>> {
  return conCambios(await conBase((base) => base.getAll('progreso')));
}

/** Progreso por id de dibujo, sin filtrar por version. Nunca rechaza. */
export async function leerTodoProgreso(): Promise<Map<string, Progreso>> {
  try {
    return await leerTodoProgresoOFallar();
  } catch (error) {
    console.warn('No se pudo leer el progreso', error);
    return conCambios([]);
  }
}

/** Nunca rechaza: si no se puede guardar, se sigue jugando y `hayAlmacenamiento` da false. */
export async function guardarProgreso(estado: EstadoPintura): Promise<void> {
  // La copia se hace antes de cualquier espera: el nino puede seguir pintando.
  porGuardar.progreso.set(estado.dibujo.id, {
    dibujoId: estado.dibujo.id,
    version: estado.dibujo.version,
    pintadas: estado.pintadas.slice(),
    completado: estaCompleto(estado),
    actualizado: new Date().toISOString(),
  });
  await intentarEscribir();
}

/** Nunca rechaza. */
export async function borrarProgreso(dibujoId: string): Promise<void> {
  porGuardar.progreso.set(dibujoId, null);
  await intentarEscribir();
}

/** Nunca rechaza. */
export async function borrarTodoProgreso(): Promise<void> {
  for (const id of (await leerTodoProgreso()).keys()) porGuardar.progreso.set(id, null);
  await intentarEscribir();
}
