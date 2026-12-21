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
/** Por debajo de esta letra, el numero deja de tener aire y llena su bloque. */
const LETRA_COMODA_PX = 13;
/** Medidas de las cifras de Nunito, en em. */
export const ALTO_CIFRA = 0.705;
const ANCHO_CIFRA = 0.6;
/** Dos cifras se pueden estrechar hasta aqui: se leen mejor altas que diminutas. */
const ESTRECHO = 0.65;
const OCUPACION = 0.9;

/** Casillas por lado de un bloque; 1 = un numero en cada casilla. */
export function ladoBloque(numero: number, escala: number): number {
  return numeroLegible(numero, escala) ? 1 : Math.max(2, Math.ceil(LADO_BLOQUE_PX / escala));
}

function letraMaxima(numero: number, ancho: number, alto: number): number {
  const anchoTexto = numero < 10 ? ANCHO_CIFRA : 2 * ANCHO_CIFRA * ESTRECHO;
  return OCUPACION * Math.min(alto / ALTO_CIFRA, ancho / anchoTexto);
}

/** Tamano de letra para un bloque de estas medidas, en pixeles. */
export function tamanoLetra(numero: number, ancho: number, alto: number): number {
  const comoda = Math.min(ancho, alto) * (numero < 10 ? 0.68 : 0.58);
  return Math.min(Math.max(comoda, LETRA_COMODA_PX), letraMaxima(numero, ancho, alto));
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
