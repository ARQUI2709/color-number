import { conBase, intentarEscribir, porGuardar } from './base';

export interface Ajustes {
  sonido: boolean;
}

export const AJUSTES_INICIALES: Ajustes = { sonido: true };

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

/** Nunca rechaza. */
export async function guardarAjustes(ajustes: Ajustes): Promise<void> {
  porGuardar.ajustes.set(CLAVE_AJUSTES, { ...ajustes });
  await intentarEscribir();
}
