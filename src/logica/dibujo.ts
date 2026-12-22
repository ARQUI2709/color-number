import { caracterANumero } from './numeros';

export type Dificultad = 'facil' | 'medio' | 'dificil';

export interface Dibujo {
  id: string;
  version: number;
  titulo: string;
  tema: string;
  dificultad: Dificultad;
  ancho: number;
  alto: number;
  paleta: string[];
  filas: string[];
  credito: { autor: string; licencia: string; url: string };
}

export const LADO_MAXIMO = 64;
export const COLORES_MAXIMOS = 24;
/**
 * Colores que se buscan en cada nivel. El maximo se cumple siempre; el minimo no: si la imagen
 * no tiene tantos colores, el dibujo queda con los suyos y no se inventan tonos.
 */
export const COLORES_POR_NIVEL: Record<Dificultad, { minimo: number; maximo: number }> = {
  facil: { minimo: 5, maximo: 10 },
  medio: { minimo: 9, maximo: 18 },
  dificil: { minimo: 12, maximo: 24 },
};

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function exigir(condicion: boolean, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(`Dibujo no valido: ${mensaje}`);
}

function leerTexto(objeto: Record<string, unknown>, campo: string): string {
  const valor = objeto[campo];
  exigir(typeof valor === 'string', `"${campo}" debe ser texto`);
  return valor;
}

function leerEntero(objeto: Record<string, unknown>, campo: string, maximo: number): number {
  const valor = objeto[campo];
  exigir(
    typeof valor === 'number' && Number.isInteger(valor) && valor >= 1 && valor <= maximo,
    `"${campo}" debe ser un entero entre 1 y ${maximo}`,
  );
  return valor;
}

function leerTextos(objeto: Record<string, unknown>, campo: string): string[] {
  const valor = objeto[campo];
  exigir(
    Array.isArray(valor) && valor.every((v) => typeof v === 'string'),
    `"${campo}" debe ser una lista de textos`,
  );
  return valor as string[];
}

/** Valida un dibujo recibido de fuera o lanza un error que dice que corregir. */
export function leerDibujo(json: unknown): Dibujo {
  exigir(esObjeto(json), 'debe ser un objeto');

  const id = leerTexto(json, 'id');
  exigir(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id), '"id" solo admite minusculas, cifras y guiones');

  const dificultad = leerTexto(json, 'dificultad');
  exigir(
    dificultad === 'facil' || dificultad === 'medio' || dificultad === 'dificil',
    `dificultad desconocida "${dificultad}"`,
  );

  const paleta = leerTextos(json, 'paleta');
  exigir(
    paleta.length <= COLORES_MAXIMOS,
    `tiene ${paleta.length} colores y el maximo es ${COLORES_MAXIMOS}`,
  );
  const { maximo } = COLORES_POR_NIVEL[dificultad];
  exigir(
    paleta.length >= 1 && paleta.length <= maximo,
    `el nivel ${dificultad} admite de 1 a ${maximo} colores y tiene ${paleta.length}`,
  );
  for (const color of paleta) {
    exigir(/^#[0-9a-f]{6}$/i.test(color), `color "${color}" sin formato #RRGGBB`);
  }

  const ancho = leerEntero(json, 'ancho', LADO_MAXIMO);
  const alto = leerEntero(json, 'alto', LADO_MAXIMO);
  const filas = leerTextos(json, 'filas');
  exigir(filas.length === alto, `tiene ${filas.length} filas y "alto" es ${alto}`);
  const usados = new Set<number>();
  filas.forEach((fila, y) => {
    exigir(
      fila.length === ancho,
      `la fila ${y + 1} tiene ${fila.length} casillas y "ancho" es ${ancho}`,
    );
    for (const caracter of fila) {
      const numero = caracterANumero(caracter);
      exigir(
        numero <= paleta.length,
        `la fila ${y + 1} usa el ${numero} y la paleta llega a ${paleta.length}`,
      );
      usados.add(numero);
    }
  });
  paleta.forEach((_, i) => exigir(usados.has(i + 1), `ninguna casilla usa el numero ${i + 1}`));

  const credito = json['credito'];
  exigir(esObjeto(credito), 'falta "credito"');

  return {
    id,
    version: leerEntero(json, 'version', Number.MAX_SAFE_INTEGER),
    titulo: leerTexto(json, 'titulo'),
    tema: leerTexto(json, 'tema'),
    dificultad,
    ancho,
    alto,
    paleta,
    filas,
    credito: {
      autor: leerTexto(credito, 'autor'),
      licencia: leerTexto(credito, 'licencia'),
      url: leerTexto(credito, 'url'),
    },
  };
}
