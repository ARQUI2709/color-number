import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb';
import type { Dibujo } from '../logica/dibujo';
import type { Ajustes } from './ajustes';
import type { Progreso } from './progreso';

interface Esquema extends DBSchema {
  progreso: { key: string; value: Progreso };
  ajustes: { key: string; value: Ajustes };
  dibujosPropios: { key: string; value: { dibujo: Dibujo; creado: number } };
}

type Almacen = 'progreso' | 'ajustes' | 'dibujosPropios';
type Base = IDBPDatabase<Esquema>;
export type Escritura = IDBPTransaction<Esquema, Almacen[], 'readwrite'>;

const ALMACENES: Almacen[] = ['progreso', 'ajustes', 'dibujosPropios'];

/**
 * Cambios que aun no estan en la base; null = borrar. Si la base falla se quedan aqui, asi que
 * tambien son la copia en memoria de la sesion. Quien lee debe darles prioridad.
 */
export const porGuardar = {
  progreso: new Map<string, Progreso | null>(),
  ajustes: new Map<string, Ajustes>(),
};

let conexion: Promise<Base> | null = null;
let fallo = false;
let ultimaEscritura: Promise<unknown> = Promise.resolve();

/** false si IndexedDB fallo o esta lleno; se muestra en la zona de adultos. */
export function hayAlmacenamiento(): boolean {
  return !fallo;
}

/** Espera lo que se este guardando, para no recargar la pagina a mitad. */
export async function esperarEscrituras(): Promise<void> {
  await ultimaEscritura.catch(() => {});
}

async function abrir(): Promise<Base> {
  // El origen github.io es compartido con otros proyectos: el nombre debe ser propio.
  return openDB<Esquema>('color-number-db', 1, {
    upgrade(base) {
      for (const almacen of ALMACENES) base.createObjectStore(almacen);
    },
    blocking(_actual, _nueva, evento) {
      conexion = null;
      (evento.target as IDBDatabase).close();
    },
    terminated() {
      conexion = null;
    },
  });
}

/** Reintenta una vez con otra conexion: iOS suele cerrarla con la app en segundo plano. */
export async function conBase<T>(operacion: (base: Base) => Promise<T>): Promise<T> {
  for (let intento = 1; ; intento++) {
    const usada = (conexion ??= abrir());
    try {
      return await operacion(await usada);
    } catch (error) {
      if (conexion === usada) conexion = null;
      void usada.then(
        (base) => base.close(),
        () => {},
      );
      if (intento === 2) {
        fallo = true;
        throw error;
      }
    }
  }
}

async function escribirTodo(
  base: Base,
  operacion?: (escritura: Escritura) => Promise<void>,
): Promise<void> {
  const escritura = base.transaction(ALMACENES, 'readwrite');
  const progreso = [...porGuardar.progreso];
  const ajustes = [...porGuardar.ajustes];
  try {
    // Todo se pide de una vez: si la app se cierra ya, el navegador alcanza a terminar.
    await Promise.all([
      escritura.done,
      ...progreso.map(async ([clave, valor]) => {
        const almacen = escritura.objectStore('progreso');
        await (valor ? almacen.put(valor, clave) : almacen.delete(clave));
      }),
      ...ajustes.map(async ([clave, valor]) => {
        await escritura.objectStore('ajustes').put(valor, clave);
      }),
      operacion?.(escritura),
    ]);
  } catch (error) {
    try {
      escritura.abort();
    } catch {
      // Ya se habia cancelado sola.
    }
    throw error;
  }
  // Si cambiaron mientras tanto, quedan para la escritura siguiente.
  for (const [clave, valor] of progreso) {
    if (porGuardar.progreso.get(clave) === valor) porGuardar.progreso.delete(clave);
  }
  for (const [clave, valor] of ajustes) {
    if (porGuardar.ajustes.get(clave) === valor) porGuardar.ajustes.delete(clave);
  }
  fallo = false;
}

/**
 * Guarda `porGuardar` y la operacion en una sola transaccion: queda todo o nada. Cada escritura
 * lleva lo mas reciente, asi que varias seguidas nunca dejan un valor viejo.
 */
export function escribir(operacion?: (escritura: Escritura) => Promise<void>): Promise<void> {
  const escritura = conBase((base) => escribirTodo(base, operacion));
  ultimaEscritura = escritura;
  return escritura;
}

/** Para progreso y ajustes: si falla, el cambio sigue en memoria y el juego continua. */
export async function intentarEscribir(): Promise<void> {
  try {
    await escribir();
  } catch (error) {
    console.warn('No se pudo guardar; se conserva en memoria', error);
  }
}
