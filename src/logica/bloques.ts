/** Medidas de las cifras de Nunito, en em. */
export const ALTO_CIFRA = 0.705;
const ANCHO_CIFRA = 0.6;
/** Letra de cerca, en proporcion a la casilla. */
const LETRA_RELATIVA = 0.68;
/** Por debajo de esta letra el numero ya no se lee bien: se usa si cabe en la casilla. */
const LETRA_COMODA_PX = 13;
/** Parte del ancho de la casilla que puede ocupar el numero. */
const ANCHO_UTIL = 0.86;
/** Dos cifras se pueden estrechar hasta aqui: se leen mejor altas que diminutas. */
const ESTRECHO = 0.65;
/** Hasta esta letra, por cada pixel de hueco, las dos cifras caben sin pasar de `ESTRECHO`. */
const LETRA_POR_HUECO = (ANCHO_UTIL * 0.99) / (2 * ANCHO_CIFRA * ESTRECHO);

/**
 * Sitio libre dentro de una casilla de `escala` pixeles: le quita la cuadricula de los dos
 * lados (como mucho un pixel por lado) y, en casillas diminutas, deja aire igualmente.
 */
export function huecoDeCasilla(escala: number): number {
  return Math.max(escala - 2, escala * 0.6);
}

/**
 * Tamano de letra, en pixeles, de los numeros de casillas de `escala` pixeles. Es el mismo
 * para todos los numeros del dibujo, con una o dos cifras, y siempre cabe dentro de su
 * casilla: al alejar mucho el numero se achica, pero no desaparece.
 */
export function letraDeCasilla(escala: number): number {
  const deseada = Math.max(escala * LETRA_RELATIVA, LETRA_COMODA_PX);
  return Math.min(deseada, huecoDeCasilla(escala) * LETRA_POR_HUECO);
}

/** Ancho maximo del numero en un sitio de este ancho: estrecha las dos cifras que no caben. */
export function anchoNumero(numero: number, letra: number, anchoSitio: number): number {
  const natural = letra * ANCHO_CIFRA * String(numero).length;
  // Una cifra nunca se estrecha: se veria mas chica que las demas.
  if (numero < 10) return natural;
  return Math.min(natural, anchoSitio * ANCHO_UTIL);
}
