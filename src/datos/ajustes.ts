import { TEMA_INICIAL, type Tema } from '../logica/temas';
import { conBase, intentarEscribir, porGuardar } from './base';

export interface Ajustes {
  sonido: boolean;
  tema: Tema;
}

export const AJUSTES_INICIALES: Ajustes = { sonido: true, tema: TEMA_INICIAL };

/** Los ajustes son un solo registro. */
export const CLAVE_AJUSTES = 'ajustes';

/** Nunca rechaza: si falla, devuelve los iniciales. */
export async function leerAjustes(): Promise<Ajustes> {
  let guardados: Ajustes | undefined;
  try {
    guardados = await conBase((base) => base.get('ajustes', CLAVE_AJUSTES));
  } catch (error) {
    console.warn('No se pudieron leer los ajustes', error);
  }
  return { ...AJUSTES_INICIALES, ...(porGuardar.ajustes.get(CLAVE_AJUSTES) ?? guardados) };
}

let enCurso = Promise.resolve();

/** Cambia solo lo indicado, un cambio tras otro para que ninguno pise al anterior. Nunca rechaza. */
export function guardarAjustes(cambios: Partial<Ajustes>): Promise<void> {
  enCurso = enCurso.then(async () => {
    porGuardar.ajustes.set(CLAVE_AJUSTES, { ...(await leerAjustes()), ...cambios });
    await intentarEscribir();
  });
  return enCurso;
}
