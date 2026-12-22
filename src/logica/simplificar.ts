import type { Color } from './agrupar';
import type { Dificultad } from './dibujo';
import { diferencia, diferencia2000 } from './lab';
import { ALTO_CONTRASTE } from './muestrear';
import { PESO_LUZ } from './regiones';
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

/**
 * Diferencia CIEDE2000 minima entre dos colores de la paleta en cada nivel: con menos, un nino
 * los confunde (tres negros casi iguales).
 */
export const DISTANCIA_MINIMA: Record<Dificultad, number> = { facil: 12, medio: 10, dificil: 8 };

/**
 * Con el dibujo ya en el minimo de colores del nivel, solo se unen dos colores bajo la distancia
 * minima si tambien en Lab se parecen tanto. CIEDE2000 achica las diferencias entre colores muy
 * vivos: un crema y el amarillo del sol, o el cafe y el gris de un gato, dan menos de 12 y un nino
 * si los distingue; tres negros casi iguales, no. Nunca se inventan colores: si la imagen no da
 * mas, el dibujo queda bajo el minimo.
 */
const CASI_IGUALES = 15;

/**
 * Une el par de colores usados mas parecido hasta que todos disten al menos `minima`. Con
 * `minimo` colores o menos, solo une los casi iguales (ver CASI_IGUALES).
 */
export function separarColores(
  rejilla: Rejilla,
  colores: readonly Color[],
  minima: number,
  minimo = 0,
): void {
  const cuenta = contarCasillas(rejilla.numeros, colores.length);
  for (;;) {
    const usados = colores.map((_, i) => i + 1).filter((numero) => cuenta[numero]! > 0);
    let a = 0;
    let b = 0;
    const sobran = usados.length > minimo;
    let menor = minima;
    for (let i = 0; i < usados.length; i++) {
      for (let j = i + 1; j < usados.length; j++) {
        const uno = colores[usados[i]! - 1]!.lab;
        const otro = colores[usados[j]! - 1]!.lab;
        const d = diferencia2000(uno, otro, PESO_LUZ);
        if (d < menor && (sobran || diferencia(uno, otro) < CASI_IGUALES)) {
          [menor, a, b] = [d, usados[i]!, usados[j]!];
        }
      }
    }
    if (!a) return;
    const [queda, sale] = cuenta[a]! >= cuenta[b]! ? [a, b] : [b, a];
    rejilla.numeros.forEach((numero, i) => {
      if (numero === sale) rejilla.numeros[i] = queda;
    });
    cuenta[queda]! += cuenta[sale]!;
    cuenta[sale] = 0;
  }
}

/** Casillas, en total, de un color que en una foto puede ser un detalle (ojo, nariz). */
const DETALLE_FOTO = 4;
/** Zonas de ese color: hasta un par (dos ojos). Mas, y son motas regadas de la textura. */
const ZONAS_DETALLE = 2;

/**
 * Solo para fotos: casillas de colores escasos (hasta DETALLE_FOTO casillas en todo el dibujo, en
 * una o dos zonas) que distan al menos `minima` (CIEDE2000) de todos los demas colores usados. Son colores reales que
 * sobreviven a separarColores, como un ojo o una nariz; la limpieza de motas no debe borrarlos.
 */
export function buscarDetallesFoto(
  rejilla: Rejilla,
  colores: readonly Color[],
  minima: number,
): Set<number> {
  const cuenta = contarCasillas(rejilla.numeros, colores.length);
  const zonas = new Array<number>(colores.length + 1).fill(0);
  for (const zona of buscarZonas(rejilla)) zonas[rejilla.numeros[zona[0]!]!]!++;
  const usados = colores.map((_, i) => i + 1).filter((numero) => cuenta[numero]! > 0);
  const detalles = new Set(
    usados.filter(
      (numero) =>
        cuenta[numero]! <= DETALLE_FOTO &&
        zonas[numero]! <= ZONAS_DETALLE &&
        usados.every(
          (otro) =>
            otro === numero ||
            diferencia2000(colores[numero - 1]!.lab, colores[otro - 1]!.lab, PESO_LUZ) >= minima,
        ),
    ),
  );
  const protegidas = new Set<number>();
  rejilla.numeros.forEach((numero, i) => {
    if (detalles.has(numero)) protegidas.add(i);
  });
  return protegidas;
}

/** Absorbe zonas diminutas en la vecina mas parecida, salvo los detalles de alto contraste. */
export function limpiarZonas(
  rejilla: Rejilla,
  colores: readonly Color[],
  diminuta: number,
  protegidas: ReadonlySet<number>,
  pixelArt: boolean,
  contraste = ALTO_CONTRASTE,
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
    if ((interior || pixelArt) && distancia(destino) >= contraste) continue;
    for (const indice of zona) rejilla.numeros[indice] = destino;
  }
}

/** Vecinas (de 8) que deben compartir otro color para que una casilla lo tome. */
const MAYORIA = 5;
/** Un color mas oscuro que esto es contorno: ni cambia ni se pierde por mayoria. */
const LUZ_CONTORNO = 35;

/**
 * Solo para fotos: quita picos y dientes que deja la textura. Una casilla toma el color de sus
 * vecinas si al menos 5 de las 8 lo comparten. No toca las vacias, las protegidas ni el
 * contorno oscuro, y las vacias no votan.
 */
export function suavizarMayoria(
  rejilla: Rejilla,
  colores: readonly Color[],
  protegidas: ReadonlySet<number>,
): void {
  const { ancho, alto } = rejilla;
  const numeros = rejilla.numeros.slice();
  const usados = new Set(numeros);
  usados.delete(0);
  const oscuro = [...usados].sort((a, b) => colores[a - 1]!.lab[0] - colores[b - 1]!.lab[0])[0];
  const contorno = oscuro !== undefined && colores[oscuro - 1]!.lab[0] < LUZ_CONTORNO ? oscuro : -1;
  const cuenta = new Array<number>(colores.length + 1).fill(0);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const indice = y * ancho + x;
      const propio = numeros[indice]!;
      if (propio === 0 || propio === contorno || protegidas.has(indice)) continue;
      cuenta.fill(0);
      for (let yy = Math.max(0, y - 1); yy <= Math.min(alto - 1, y + 1); yy++) {
        for (let xx = Math.max(0, x - 1); xx <= Math.min(ancho - 1, x + 1); xx++) {
          const vecino = numeros[yy * ancho + xx]!;
          if (vecino !== 0 && (yy !== y || xx !== x)) cuenta[vecino]!++;
        }
      }
      let mejor = propio;
      for (let numero = 1; numero < cuenta.length; numero++) {
        if (cuenta[numero]! > cuenta[mejor]!) mejor = numero;
      }
      if (mejor !== propio && cuenta[mejor]! >= MAYORIA) rejilla.numeros[indice] = mejor;
    }
  }
}
