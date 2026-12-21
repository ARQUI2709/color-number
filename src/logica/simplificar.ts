import type { Color } from './agrupar';
import { diferencia } from './lab';
import { ALTO_CONTRASTE } from './muestrear';
import { buscarZonas, contarCasillas, vecinos, type Rejilla } from './rejilla';

/** Colores mas parecidos que esto solo se conservan si hacen falta para el minimo del nivel. */
const PARECIDOS = 12;
/** Mas parecidos que esto, un nino no los distingue: se unen siempre. */
export const IGUALES = 10;

/** Une colores en `rejilla` hasta que se distingan y no pasen del maximo. */
export function fusionarColores(
  rejilla: Rejilla,
  colores: readonly Color[],
  minimo: number,
  maximo: number,
): void {
  const cuenta = contarCasillas(rejilla.numeros, colores.length);
  for (;;) {
    const usados = colores.map((_, i) => i + 1).filter((numero) => cuenta[numero]! > 0);
    let cercanos = { a: 0, b: 0, distancia: Infinity };
    let barato = { a: 0, b: 0, costo: Infinity };
    usados.forEach((a, i) => {
      for (const b of usados.slice(i + 1)) {
        const distancia = diferencia(colores[a - 1]!.lab, colores[b - 1]!.lab);
        const na = cuenta[a]!;
        const nb = cuenta[b]!;
        const costo = (distancia ** 2 * na * nb) / (na + nb);
        if (distancia < cercanos.distancia) cercanos = { a, b, distancia };
        if (costo < barato.costo) barato = { a, b, costo };
      }
    });
    const limite = usados.length > minimo ? PARECIDOS : IGUALES;
    const seConfunden = cercanos.distancia < limite;
    if (!seConfunden && usados.length <= maximo) return;
    const { a, b } = seConfunden ? cercanos : barato;
    const [queda, sale] = cuenta[a]! >= cuenta[b]! ? [a, b] : [b, a];
    rejilla.numeros.forEach((numero, i) => {
      if (numero === sale) rejilla.numeros[i] = queda;
    });
    cuenta[queda]! += cuenta[sale]!;
    cuenta[sale] = 0;
  }
}

/** Absorbe zonas diminutas en la vecina mas parecida, salvo los detalles de alto contraste. */
export function limpiarZonas(
  rejilla: Rejilla,
  colores: readonly Color[],
  diminuta: number,
  protegidas: ReadonlySet<number>,
  pixelArt: boolean,
): void {
  const zonas = buscarZonas(rejilla)
    .filter((zona) => zona.length <= diminuta)
    .sort((a, b) => a.length - b.length);
  for (const zona of zonas) {
    if (zona.some((indice) => protegidas.has(indice))) continue;
    const { lab } = colores[rejilla.numeros[zona[0]!]! - 1]!;
    const alrededor = zona
      .flatMap((indice) => vecinos(rejilla, indice))
      .filter((indice) => !zona.includes(indice))
      .map((indice) => rejilla.numeros[indice]!);
    const opciones = alrededor.filter((numero) => numero !== 0);
    const distancia = (numero: number): number => diferencia(lab, colores[numero - 1]!.lab);
    const destino = [...opciones].sort((a, b) => distancia(a) - distancia(b))[0];
    if (destino === undefined) {
      // Una mota fuera de la figura; en pixel art si puede ser intencional.
      if (!pixelArt) for (const indice of zona) rejilla.numeros[indice] = 0;
      continue;
    }
    // Junto al borde, el contraste suele ser un trozo de contorno y no un ojo.
    const interior = opciones.length === alrededor.length;
    if ((interior || pixelArt) && distancia(destino) >= ALTO_CONTRASTE) continue;
    for (const indice of zona) rejilla.numeros[indice] = destino;
  }
}
