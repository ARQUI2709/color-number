import { SIN_COLOR, type Color } from './agrupar';
import { diferencia } from './lab';
import type { Trama } from './pixelArt';
import { vecinos, type Rejilla } from './rejilla';

/** Contraste con el que un detalle se considera importante, como un ojo. */
export const ALTO_CONTRASTE = 35;

const MUESTRAS_MAXIMAS = 24;
/** Lo que vale un pixel de una linea mas delgada que media casilla. */
const PESO_LINEA = 0.2;

/** Donde cae la cuadricula sobre la imagen; `paso` es el lado de la casilla en pixeles. */
export interface Cuadricula {
  x: number;
  y: number;
  paso: number;
  ancho: number;
  alto: number;
  /** Cada casilla corresponde a puntos completos del pixel art. */
  exacta: boolean;
}

interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Limites de la figura sin contar motas sueltas; null si no hay figura. */
export function buscarLimites(figura: Uint8Array, ancho: number, alto: number): Caja | null {
  const columnas = new Float64Array(ancho);
  const filas = new Float64Array(alto);
  figura.forEach((dentro, i) => {
    if (!dentro) return;
    columnas[i % ancho]!++;
    filas[Math.floor(i / ancho)]!++;
  });
  const extremos = (cuenta: Float64Array, lado: number): [number, number] => {
    const minimo = Math.max(1, lado * 0.004);
    let desde = 0;
    let hasta = cuenta.length;
    while (desde < hasta && cuenta[desde]! < minimo) desde++;
    while (hasta > desde && cuenta[hasta - 1]! < minimo) hasta--;
    return [desde, hasta];
  };
  const [x0, x1] = extremos(columnas, alto);
  const [y0, y1] = extremos(filas, ancho);
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

export function ubicarCuadricula(
  { x0, y0, x1, y1 }: Caja,
  trama: Trama | null,
  lados: { minimo: number; maximo: number; ideal: number },
): Cuadricula {
  if (trama) {
    const { paso, faseX, faseY } = trama;
    const puntos = (desde: number, hasta: number, fase: number): [number, number] => {
      const primero = Math.floor((desde - fase) / paso + 0.3);
      return [primero, Math.max(1, Math.ceil((hasta - fase) / paso - 0.3) - primero)];
    };
    const [px, ancho] = puntos(x0, x1, faseX);
    const [py, alto] = puntos(y0, y1, faseY);
    const lado = Math.max(ancho, alto);
    // Un punto pequeno se repite en varias casillas y muchos puntos se juntan en una,
    // siempre en numeros enteros para no deformar.
    const repetir = Math.min(Math.ceil(lados.minimo / lado), Math.floor(lados.maximo / lado));
    const juntar = Math.ceil(lado / lados.maximo);
    const factor = Math.max(1, repetir) / juntar;
    if (juntar === 1 || Math.ceil(lado / juntar) >= lados.minimo) {
      return {
        x: px * paso + faseX,
        y: py * paso + faseY,
        paso: paso / factor,
        ancho: Math.ceil(ancho * factor),
        alto: Math.ceil(alto * factor),
        exacta: true,
      };
    }
  }
  const paso = Math.max(x1 - x0, y1 - y0) / lados.ideal;
  const ancho = Math.max(1, Math.round((x1 - x0) / paso));
  const alto = Math.max(1, Math.round((y1 - y0) / paso));
  return {
    x: (x0 + x1 - ancho * paso) / 2,
    y: (y0 + y1 - alto * paso) / 2,
    paso,
    ancho,
    alto,
    exacta: false,
  };
}

/** 1 en los pixeles de lineas mas delgadas que `grosor`, en horizontal o en vertical. */
function buscarLineas(etiquetas: Uint8Array, anchoImagen: number, grosor: number): Uint8Array {
  const lineas = new Uint8Array(etiquetas.length);
  const altoImagen = etiquetas.length / anchoImagen;
  const recorrer = (inicio: number, salto: number, largo: number): void => {
    let desde = 0;
    for (let k = 1; k <= largo; k++) {
      if (k < largo && etiquetas[inicio + k * salto] === etiquetas[inicio + desde * salto]) {
        continue;
      }
      if (k - desde < grosor) {
        for (let j = desde; j < k; j++) lineas[inicio + j * salto] = 1;
      }
      desde = k;
    }
  };
  for (let y = 0; y < altoImagen; y++) recorrer(y * anchoImagen, 1, anchoImagen);
  for (let x = 0; x < anchoImagen; x++) recorrer(x, anchoImagen, altoImagen);
  return lineas;
}

/** Asigna a cada casilla su color dominante; los numeros son la posicion en `colores` mas 1. */
export function leerCasillas(
  etiquetas: Uint8Array,
  anchoImagen: number,
  { x, y, paso, ancho, alto, exacta }: Cuadricula,
  colores: number,
): Rejilla {
  const altoImagen = etiquetas.length / anchoImagen;
  // Sin esto, los contornos finos ganan en unas casillas si y en otras no.
  const lineas = exacta ? null : buscarLineas(etiquetas, anchoImagen, paso / 2);
  const muestras = Math.min(MUESTRAS_MAXIMAS, Math.max(exacta ? 1 : 4, Math.ceil(paso)));
  // En pixel art se mira el centro: el borde puede traer lineas o mezcla de colores.
  const margen = exacta && paso >= 4 ? 0.2 : 0;
  const puntos = Array.from(
    { length: muestras },
    (_, i) => margen + ((i + 0.5) / muestras) * (1 - 2 * margen),
  );
  const numeros = new Uint8Array(ancho * alto);
  const votos = new Float64Array(colores);
  for (let casilla = 0; casilla < numeros.length; casilla++) {
    votos.fill(0);
    let vacias = 0;
    for (const dy of puntos) {
      const fila = Math.floor(y + (Math.floor(casilla / ancho) + dy) * paso);
      for (const dx of puntos) {
        const columna = Math.floor(x + ((casilla % ancho) + dx) * paso);
        const dentro = columna >= 0 && fila >= 0 && columna < anchoImagen && fila < altoImagen;
        const indice = fila * anchoImagen + columna;
        const etiqueta = dentro ? etiquetas[indice]! : SIN_COLOR;
        if (etiqueta === SIN_COLOR) vacias++;
        else votos[etiqueta]! += lineas?.[indice] ? PESO_LINEA : 1;
      }
    }
    if (vacias * 2 <= muestras * muestras) {
      numeros[casilla] = votos.indexOf(Math.max(...votos)) + 1;
    }
  }
  return { ancho, alto, numeros };
}

interface Mancha {
  casilla: number;
  etiqueta: number;
  pixeles: number;
}

/** Manchas de un color, compactas y de alrededor de una casilla. */
function buscarManchas(
  etiquetas: Uint8Array,
  anchoImagen: number,
  { x, y, paso, ancho, alto }: Cuadricula,
): Mancha[] {
  const vistas = new Uint8Array(etiquetas.length);
  const cola = new Int32Array(etiquetas.length);
  const manchas: Mancha[] = [];
  for (let i = 0; i < etiquetas.length; i++) {
    const etiqueta = etiquetas[i]!;
    if (vistas[i] || etiqueta === SIN_COLOR) continue;
    let fin = 0;
    const agregar = (indice: number): void => {
      if (vistas[indice] || etiquetas[indice] !== etiqueta) return;
      vistas[indice] = 1;
      cola[fin++] = indice;
    };
    agregar(i);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = 0;
    let y1 = 0;
    for (let inicio = 0; inicio < fin; inicio++) {
      const actual = cola[inicio]!;
      const px = actual % anchoImagen;
      const py = (actual - px) / anchoImagen;
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px + 1);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py + 1);
      if (px > 0) agregar(actual - 1);
      if (px < anchoImagen - 1) agregar(actual + 1);
      if (actual >= anchoImagen) agregar(actual - anchoImagen);
      if (actual + anchoImagen < etiquetas.length) agregar(actual + anchoImagen);
    }
    const compacta = fin >= (x1 - x0) * (y1 - y0) * 0.5;
    if (!compacta || Math.max(x1 - x0, y1 - y0) > paso * 1.8 || fin < paso * paso * 0.12) continue;
    const cx = Math.floor(((x0 + x1) / 2 - x) / paso);
    const cy = Math.floor(((y0 + y1) / 2 - y) / paso);
    if (cx < 0 || cy < 0 || cx >= ancho || cy >= alto) continue;
    manchas.push({ casilla: cy * ancho + cx, etiqueta, pixeles: fin });
  }
  return manchas.sort((a, b) => b.pixeles - a.pixeles || a.casilla - b.casilla);
}

/**
 * Devuelve a la rejilla las manchas pequenas y muy distintas (ojos, narices) que perdieron la
 * votacion. Modifica la rejilla y devuelve las casillas recuperadas.
 */
export function rescatarDetalles(
  etiquetas: Uint8Array,
  anchoImagen: number,
  cuadricula: Cuadricula,
  rejilla: Rejilla,
  colores: readonly Color[],
): Set<number> {
  const recuperadas = new Set<number>();
  for (const { casilla, etiqueta } of buscarManchas(etiquetas, anchoImagen, cuadricula)) {
    const actual = rejilla.numeros[casilla]!;
    const alrededor = vecinos(rejilla, casilla);
    const interior = alrededor.length === 4 && alrededor.every((v) => rejilla.numeros[v] !== 0);
    const yaEsta = [casilla, ...alrededor].some((v) => rejilla.numeros[v] === etiqueta + 1);
    if (actual === 0 || !interior || yaEsta || recuperadas.has(casilla)) continue;
    if (diferencia(colores[actual - 1]!.lab, colores[etiqueta]!.lab) < ALTO_CONTRASTE) continue;
    rejilla.numeros[casilla] = etiqueta + 1;
    recuperadas.add(casilla);
  }
  return recuperadas;
}
