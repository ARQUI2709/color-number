import { leerDibujo, type Dibujo } from '../logica/dibujo';
import { PREFIJO_PROPIO } from '../logica/respaldo';
import { conBase, escribir } from './base';

/** Como `listarPropios`, pero rechaza si la base no se puede leer. */
export async function listarPropiosOFallar(): Promise<Dibujo[]> {
  const guardados = await conBase((base) => base.getAll('dibujosPropios'));
  return guardados.sort((a, b) => b.creado - a.creado).map(({ dibujo }) => dibujo);
}

/** Del mas nuevo al mas viejo. Los ids de dibujos propios empiezan por "propio-". */
export async function listarPropios(): Promise<Dibujo[]> {
  try {
    return await listarPropiosOFallar();
  } catch (error) {
    console.warn('No se pudieron leer los dibujos propios', error);
    return [];
  }
}

/** Rechaza si no se pudo guardar: el adulto debe enterarse. */
export async function guardarPropio(dibujo: Dibujo): Promise<void> {
  // Un dibujo no valido danaria tambien los respaldos.
  const valido = leerDibujo(dibujo);
  if (!valido.id.startsWith(PREFIJO_PROPIO)) {
    throw new Error(`El id de un dibujo propio debe empezar por "${PREFIJO_PROPIO}"`);
  }
  const creado = Date.now();
  await escribir(async (escritura) => {
    await escritura.objectStore('dibujosPropios').put({ dibujo: valido, creado }, valido.id);
  });
}

/** Borra el dibujo y su progreso. Rechaza si no se pudo. */
export async function borrarPropio(id: string): Promise<void> {
  await escribir(async (escritura) => {
    await escritura.objectStore('progreso').delete(id);
    await escritura.objectStore('dibujosPropios').delete(id);
  });
}
