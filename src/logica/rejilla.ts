import { numeroACaracter } from './numeros';

/** Casillas fila por fila; 0 = vacia. */
export interface Rejilla {
  ancho: number;
  alto: number;
  numeros: Uint8Array;
}

/** Indices de los 4 vecinos que existen. */
export function vecinos({ ancho, alto }: Rejilla, indice: number): number[] {
  const x = indice % ancho;
  const lista: number[] = [];
  if (indice >= ancho) lista.push(indice - ancho);
  if (x > 0) lista.push(indice - 1);
  if (x < ancho - 1) lista.push(indice + 1);
  if (indice < ancho * (alto - 1)) lista.push(indice + ancho);
  return lista;
}

/** Casillas contiguas con el mismo numero que `inicio`; [] si esta vacia. */
export function zonaDesde(rejilla: Rejilla, inicio: number): number[] {
  const numero = rejilla.numeros[inicio];
  if (!numero) return [];
  // Un Set recorre tambien lo que se le agrega durante el ciclo: sirve de cola.
  const vistas = new Set([inicio]);
  for (const indice of vistas) {
    for (const vecino of vecinos(rejilla, indice)) {
      if (rejilla.numeros[vecino] === numero) vistas.add(vecino);
    }
  }
  return [...vistas];
}

export function buscarZonas(rejilla: Rejilla): number[][] {
  const vistas = new Uint8Array(rejilla.numeros.length);
  const zonas: number[][] = [];
  rejilla.numeros.forEach((numero, i) => {
    if (numero === 0 || vistas[i]) return;
    const zona = zonaDesde(rejilla, i);
    for (const indice of zona) vistas[indice] = 1;
    zonas.push(zona);
  });
  return zonas;
}

/** Casillas por numero; la posicion 0 cuenta las vacias. */
export function contarCasillas(numeros: Uint8Array, colores: number): number[] {
  const cuenta = new Array<number>(colores + 1).fill(0);
  for (const numero of numeros) cuenta[numero]!++;
  return cuenta;
}

/** Retira los colores sin uso y numera desde 1, de mas a menos casillas. */
export function numerar<T>(
  rejilla: Rejilla,
  paleta: readonly T[],
): { rejilla: Rejilla; paleta: T[] } {
  const cuenta = contarCasillas(rejilla.numeros, paleta.length);
  const orden = paleta
    .map((_, i) => i + 1)
    .filter((numero) => cuenta[numero]! > 0)
    .sort((a, b) => cuenta[b]! - cuenta[a]! || a - b);
  const nuevo = new Uint8Array(paleta.length + 1);
  orden.forEach((numero, i) => (nuevo[numero] = i + 1));
  return {
    rejilla: { ...rejilla, numeros: rejilla.numeros.map((numero) => nuevo[numero]!) },
    paleta: orden.map((numero) => paleta[numero - 1]!),
  };
}

export function aFilas({ ancho, alto, numeros }: Rejilla): string[] {
  return Array.from({ length: alto }, (_, y) =>
    Array.from(numeros.subarray(y * ancho, (y + 1) * ancho), numeroACaracter).join(''),
  );
}
