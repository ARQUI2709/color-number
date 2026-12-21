import type { Dibujo } from '../logica/dibujo';
import { elegirProgreso, escribirRespaldo, interpretarRespaldo } from '../logica/respaldo';
import { CLAVE_AJUSTES, leerAjustes, type Ajustes } from './ajustes';
import { escribir } from './base';
import { listarPropiosOFallar } from './dibujosPropios';
import { leerTodoProgresoOFallar, type Progreso } from './progreso';

export interface Respaldo {
  progreso: Progreso[];
  ajustes: Ajustes;
  dibujosPropios: Dibujo[];
}

export interface Resumen {
  dibujosConProgreso: number;
  dibujosPropios: number;
}

/** Rechaza si no se puede leer todo: un respaldo incompleto daria falsa confianza. */
export async function exportarRespaldo(): Promise<Blob> {
  const [progreso, ajustes, dibujosPropios] = await Promise.all([
    leerTodoProgresoOFallar(),
    leerAjustes(),
    listarPropiosOFallar(),
  ]);
  const texto = escribirRespaldo({ progreso: [...progreso.values()], ajustes, dibujosPropios });
  return new Blob([texto], { type: 'application/json' });
}

/** Valida todo sin escribir nada; rechaza si el archivo esta danado o es ajeno. */
export async function leerRespaldo(archivo: Blob): Promise<Respaldo> {
  return interpretarRespaldo(await archivo.text());
}

/**
 * Escribe un respaldo ya validado y confirmado, en una sola transaccion.
 *
 * Combina, no reemplaza: lo que no esta en el respaldo se conserva. Si un dibujo esta en ambos
 * lados queda el progreso con mas casillas pintadas, y el dibujo propio de version mas nueva (a
 * igual version, el del respaldo). Los ajustes son los del respaldo.
 */
export async function importarRespaldo(respaldo: Respaldo): Promise<Resumen> {
  const ahora = Date.now();
  await escribir(async (escritura) => {
    const progresos = escritura.objectStore('progreso');
    const propios = escritura.objectStore('dibujosPropios');
    await escritura.objectStore('ajustes').put({ ...respaldo.ajustes }, CLAVE_AJUSTES);
    for (const [i, dibujo] of respaldo.dibujosPropios.entries()) {
      const actual = await propios.get(dibujo.id);
      if (actual && actual.dibujo.version > dibujo.version) continue;
      // Vienen del mas nuevo al mas viejo; asi conservan ese orden.
      await propios.put({ dibujo, creado: actual?.creado ?? ahora - i }, dibujo.id);
    }
    for (const nuevo of respaldo.progreso) {
      const actual = await progresos.get(nuevo.dibujoId);
      await progresos.put(actual ? elegirProgreso(nuevo, actual) : nuevo, nuevo.dibujoId);
    }
  });
  return {
    dibujosConProgreso: respaldo.progreso.length,
    dibujosPropios: respaldo.dibujosPropios.length,
  };
}
