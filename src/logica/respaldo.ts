import type { Progreso } from '../datos/progreso';
import type { Respaldo } from '../datos/respaldo';
import { LADO_MAXIMO, leerDibujo, type Dibujo } from './dibujo';
import { esTema, TEMA_INICIAL } from './temas';

export const PREFIJO_PROPIO = 'propio-';

const APP = 'color-number';
/** Sube si cambia la forma del archivo. */
const FORMATO = 1;

/** false si es de otra version o de otro tamano del dibujo. */
export function sirvePara(progreso: Progreso, dibujo: Dibujo): boolean {
  return (
    progreso.version === dibujo.version && progreso.pintadas.length === dibujo.ancho * dibujo.alto
  );
}

/** Progreso que se conserva al combinar: version mas nueva, mas casillas o mas reciente. */
export function elegirProgreso(a: Progreso, b: Progreso): Progreso {
  const pintadas = ({ pintadas }: Progreso) => pintadas.reduce((suma, p) => suma + p, 0);
  const diferencia = a.version - b.version || pintadas(a) - pintadas(b);
  if (diferencia !== 0) return diferencia > 0 ? a : b;
  return a.actualizado >= b.actualizado ? a : b;
}

/** Omite el progreso de dibujos propios que ya no existen o cambiaron. */
export function escribirRespaldo(respaldo: Respaldo): string {
  const propios = new Map(respaldo.dibujosPropios.map((dibujo) => [dibujo.id, dibujo]));
  return JSON.stringify({
    app: APP,
    formato: FORMATO,
    creado: new Date().toISOString(),
    ajustes: respaldo.ajustes,
    dibujosPropios: respaldo.dibujosPropios,
    progreso: respaldo.progreso
      .filter((progreso) => {
        const propio = propios.get(progreso.dibujoId);
        return propio ? sirvePara(progreso, propio) : !progreso.dibujoId.startsWith(PREFIJO_PROPIO);
      })
      .map((progreso) => ({ ...progreso, pintadas: progreso.pintadas.join('') })),
  });
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function exigir(condicion: boolean, detalle: string): asserts condicion {
  if (!condicion) throw new Error(`El respaldo está dañado: ${detalle}.`);
}

function exigirUnicos(ids: string[], que: string): void {
  exigir(new Set(ids).size === ids.length, `hay ${que} repetidos`);
}

function leerPropio(json: unknown): Dibujo {
  let dibujo: Dibujo;
  try {
    dibujo = leerDibujo(json);
  } catch (error) {
    throw new Error(`El respaldo está dañado: ${(error as Error).message}.`);
  }
  exigir(dibujo.id.startsWith(PREFIJO_PROPIO), `"${dibujo.id}" no es un dibujo propio`);
  return dibujo;
}

function leerProgreso(json: unknown): Progreso {
  exigir(esObjeto(json), 'un progreso no es un objeto');
  const { dibujoId, version, pintadas, completado, actualizado } = json;
  exigir(
    typeof dibujoId === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(dibujoId),
    'un progreso no dice de qué dibujo es',
  );
  exigir(
    typeof version === 'number' && Number.isSafeInteger(version) && version >= 1,
    `versión no válida en "${dibujoId}"`,
  );
  exigir(
    typeof pintadas === 'string' &&
      pintadas.length <= LADO_MAXIMO * LADO_MAXIMO &&
      /^[01]+$/.test(pintadas),
    `casillas no válidas en "${dibujoId}"`,
  );
  exigir(typeof completado === 'boolean', `falta "completado" en "${dibujoId}"`);
  exigir(
    typeof actualizado === 'string' && !Number.isNaN(Date.parse(actualizado)),
    `fecha no válida en "${dibujoId}"`,
  );
  return {
    dibujoId,
    version,
    pintadas: Uint8Array.from(pintadas, Number),
    completado,
    actualizado: new Date(actualizado).toISOString(),
  };
}

/** Valida el archivo completo o lanza un error que se le puede mostrar al adulto. */
export function interpretarRespaldo(texto: string): Respaldo {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new Error('El archivo está dañado o no es un respaldo.');
  }
  if (!esObjeto(json) || json['app'] !== APP) {
    throw new Error('El archivo no es un respaldo de color-number.');
  }
  const formato = json['formato'];
  if (typeof formato === 'number' && formato > FORMATO) {
    throw new Error('El respaldo es de una versión más nueva: actualiza la app primero.');
  }
  exigir(formato === FORMATO, 'formato desconocido');

  const ajustes = json['ajustes'];
  exigir(esObjeto(ajustes) && typeof ajustes['sonido'] === 'boolean', 'ajustes no válidos');
  // Los respaldos de la 0.3 no traen tema.
  const tema = ajustes['tema'] ?? TEMA_INICIAL;
  exigir(esTema(tema), 'ajustes no válidos');
  exigir(Array.isArray(json['dibujosPropios']), 'falta la lista de dibujos propios');
  exigir(Array.isArray(json['progreso']), 'falta la lista de progreso');

  const dibujosPropios = json['dibujosPropios'].map(leerPropio);
  const progreso = json['progreso'].map(leerProgreso);
  const propios = new Map(dibujosPropios.map((dibujo) => [dibujo.id, dibujo]));
  exigirUnicos(
    dibujosPropios.map(({ id }) => id),
    'dibujos',
  );
  exigirUnicos(
    progreso.map(({ dibujoId }) => dibujoId),
    'progresos',
  );
  for (const uno of progreso) {
    if (!uno.dibujoId.startsWith(PREFIJO_PROPIO)) continue;
    const dibujo = propios.get(uno.dibujoId);
    exigir(
      dibujo !== undefined && sirvePara(uno, dibujo),
      `el progreso de "${uno.dibujoId}" no corresponde a su dibujo`,
    );
  }
  return { progreso, ajustes: { sonido: ajustes['sonido'], tema }, dibujosPropios };
}
