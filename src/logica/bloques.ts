import { numeroLegible } from './vista';

/** Rectangulo de casillas del mismo numero que comparten una sola cifra grande. */
export interface Bloque {
  numero: number;
  columna: number;
  fila: number;
  ancho: number;
  alto: number;
}

/** Lado que busca un bloque cuando las casillas son muy pequenas para leer su numero. */
const LADO_BLOQUE_PX = 20;
/** Por debajo de esta letra el numero ya no se lee bien. */
const LETRA_COMODA_PX = 13;
/** Medidas de las cifras de Nunito, en em. */
export const ALTO_CIFRA = 0.705;
const ANCHO_CIFRA = 0.6;
/** Dos cifras se pueden estrechar hasta aqui: se leen mejor altas que diminutas. */
const ESTRECHO = 0.65;
const OCUPACION = 0.9;
/** Parte del ancho de su sitio que puede ocupar el numero. */
const ANCHO_UTIL = 0.86;

/** Casillas por lado de un bloque; 1 = un numero en cada casilla. */
export function ladoBloque(numero: number, escala: number): number {
  return numeroLegible(numero, escala) ? 1 : Math.max(2, Math.ceil(LADO_BLOQUE_PX / escala));
}

function letraMaxima(numero: number, ancho: number, alto: number): number {
  const anchoTexto = numero < 10 ? ANCHO_CIFRA : 2 * ANCHO_CIFRA * ESTRECHO;
  return OCUPACION * Math.min(alto / ALTO_CIFRA, ancho / anchoTexto);
}

/**
 * Tamano de letra, en pixeles, de todos los numeros del dibujo a esta escala: el mismo en
 * cada bloque y cada trozo, con una o dos cifras. Sale del bloque mas pequeno de numeros
 * de una cifra; las de dos cifras se estrechan con `anchoNumero`.
 */
export function letraDelDibujo(escala: number): number {
  const lado = ladoBloque(1, escala) * escala;
  const comoda = Math.max(lado * 0.68, LETRA_COMODA_PX);
  return Math.min(comoda, letraMaxima(1, lado, lado));
}

/**
 * Si el numero, con la letra del dibujo y estrechado al maximo, cabe en un sitio de estas
 * medidas. Un trozo que queda mas pequeno al pintar alrededor se queda sin numero: asi no
 * cambia de tamano ni sale cortado; al ampliar vuelve a aparecer.
 */
export function cabeNumero(numero: number, letra: number, ancho: number, alto: number): boolean {
  // Una cifra nunca se estrecha: se veria mas chica que las demas.
  const estrecho = letra * ANCHO_CIFRA * (numero < 10 ? 1 : 2 * ESTRECHO);
  return alto >= letra * ALTO_CIFRA && ancho >= estrecho;
}

/** Ancho maximo del numero en un sitio de este ancho: estrecha las dos cifras que no caben. */
export function anchoNumero(numero: number, letra: number, anchoSitio: number): number {
  const natural = letra * ANCHO_CIFRA * String(numero).length;
  if (numero < 10) return natural;
  return Math.min(natural, Math.max(anchoSitio * ANCHO_UTIL, natural * ESTRECHO));
}

/** Formas de hasta `lado` x `lado`, primero las que dejan escribir mas grande. */
function crearFormas(numero: number, lado: number): { ancho: number; alto: number }[] {
  const lados = Array.from({ length: lado }, (_, i) => i + 1);
  const letra = (f: { ancho: number; alto: number }) => letraMaxima(numero, f.ancho, f.alto);
  return lados
    .flatMap((ancho) => lados.map((alto) => ({ ancho, alto })))
    .sort((a, b) => letra(b) - letra(a) || b.ancho * b.alto - a.ancho * a.alto);
}

/** Reparte las casillas en bloques de un mismo numero: cada una queda en exactamente uno. */
export function agrupar(
  casillas: readonly number[],
  numeros: Uint8Array,
  anchoDibujo: number,
  escala: number,
): Bloque[] {
  const porNumero = new Map<number, number[]>();
  for (const i of casillas) {
    const numero = numeros[i]!;
    if (numero === 0) continue;
    const propias = porNumero.get(numero);
    if (propias) propias.push(i);
    else porNumero.set(numero, [i]);
  }

  const bloques: Bloque[] = [];
  // El numero de cada casilla sin repartir; 0 = ya tiene bloque.
  const libres = new Uint8Array(numeros.length);
  const cabe = (numero: number, inicio: number, ancho: number, alto: number): boolean => {
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        if (libres[inicio + y * anchoDibujo + x] !== numero) return false;
      }
    }
    return true;
  };
  for (const [numero, propias] of porNumero) {
    propias.forEach((i) => (libres[i] = numero));
    for (const { ancho, alto } of crearFormas(numero, ladoBloque(numero, escala))) {
      for (const i of propias) {
        const columna = i % anchoDibujo;
        if (columna + ancho > anchoDibujo || !cabe(numero, i, ancho, alto)) continue;
        const bloque = { numero, columna, fila: Math.floor(i / anchoDibujo), ancho, alto };
        for (const cubierta of casillasDe(bloque, anchoDibujo)) libres[cubierta] = 0;
        bloques.push(bloque);
      }
    }
  }
  return bloques;
}

export function casillasDe(bloque: Bloque, anchoDibujo: number): number[] {
  const casillas: number[] = [];
  for (let y = bloque.fila; y < bloque.fila + bloque.alto; y++) {
    for (let x = bloque.columna; x < bloque.columna + bloque.ancho; x++) {
      casillas.push(y * anchoDibujo + x);
    }
  }
  return casillas;
}
