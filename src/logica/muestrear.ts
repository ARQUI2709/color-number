import { SIN_COLOR, type Color } from './agrupar';
import type { Cuadricula, Eje } from './cuadricula';
import { diferencia } from './lab';
import { recorrerManchas } from './manchas';
import { buscarZonas, vecinos, type Rejilla } from './rejilla';
import type { Trazos } from './trazos';

/** Contraste con el que un detalle se considera importante, como un ojo. */
export const ALTO_CONTRASTE = 35;

const MUESTRAS_MAXIMAS = 24;
/** Parte de la casilla que debe cruzar una linea para pintarla. */
const CRUCE_MINIMO = 0.45;
const CRUCE_PARCIAL = 0.35;
/** Una mancha que ocupa menos de esta parte de una casilla no se alcanza a dibujar. */
const MANCHA_MINIMA = 0.3;
/** Una pupila puede quitarle una casilla a un ojo diminuto; un brillo a la nariz, no. */
const CONTRASTE_OJO = 60;
const MANCHA_MINIMA_EXTRA = 0.2;
const CONTRASTE_EXTRA = 12;
/** Una linea no puede tapar mas de esto de una parte pequena (una ceja, los dientes). */
const TAPADO_MAXIMO = 0.6;
const PARTE_PEQUENA = 24;
const DELGADA = 0.5;
/** Lado mayor de un detalle, en casillas. */
const MANCHA_MAXIMA = 3.4;
/** Desde esta parte de su caja, una mancha es redonda o cuadrada y se dibuja pareja. */
const MANCHA_LLENA = 0.74;

/** Asigna a cada casilla su color dominante; los numeros son la posicion en `colores` mas 1. */
export function leerCasillas(
  etiquetas: Uint8Array,
  anchoImagen: number,
  { x, y, paso, ancho, alto, exacta }: Cuadricula,
  colores: number,
): Rejilla {
  const altoImagen = etiquetas.length / anchoImagen;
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
        else votos[etiqueta]!++;
      }
    }
    if (vacias * 2 <= muestras * muestras) {
      numeros[casilla] = votos.indexOf(Math.max(...votos)) + 1;
    }
  }
  return { ancho, alto, numeros };
}

function esInterior(rejilla: Rejilla, casilla: number): boolean {
  const alrededor = vecinos(rejilla, casilla);
  return alrededor.length === 4 && alrededor.every((v) => rejilla.numeros[v] !== 0);
}

/**
 * Pinta las lineas de al menos `grosorMinimo` casillas. Cada casilla que cruza el eje toma su
 * color completo: asi el contorno no se corta donde cae entre dos casillas. Devuelve las que pinto.
 */
export function pintarTrazos(
  rejilla: Rejilla,
  { eje, grosor }: Trazos,
  anchoImagen: number,
  { x, y, paso, ancho, alto }: Cuadricula,
  grosorMinimo: number,
): Set<number> {
  const cruces = new Map<number, Map<number, number>>();
  const delgadas = new Set<number>();
  for (let i = 0; i < eje.length; i++) {
    const etiqueta = eje[i]!;
    if (etiqueta === SIN_COLOR || grosor[i]! < grosorMinimo * paso) continue;
    const columna = Math.floor(((i % anchoImagen) + 0.5 - x) / paso);
    const fila = Math.floor((Math.floor(i / anchoImagen) + 0.5 - y) / paso);
    if (columna < 0 || fila < 0 || columna >= ancho || fila >= alto) continue;
    const casilla = fila * ancho + columna;
    const colores = cruces.get(casilla) ?? new Map<number, number>();
    colores.set(etiqueta, (colores.get(etiqueta) ?? 0) + 1);
    cruces.set(casilla, colores);
    if (grosor[i]! < paso * DELGADA) delgadas.add(casilla);
  }
  const largos = new Map<number, number>();
  // Al pasar de una fila a otra la linea puede quedar repartida: la toma la casilla que mas cruza.
  const repartida = (casilla: number, etiqueta: number, largo: number): boolean => {
    if (largo < paso * CRUCE_PARCIAL) return false;
    return vecinos(rejilla, casilla).some((v) => {
      const otro = cruces.get(v)?.get(etiqueta) ?? 0;
      return (
        otro < paso * CRUCE_MINIMO && (otro < largo || v > casilla) && otro + largo >= paso * 0.75
      );
    });
  };
  const antes = rejilla.numeros.slice();
  for (const [casilla, colores] of cruces) {
    const [etiqueta, largo] = [...colores].sort((a, b) => b[1] - a[1])[0]!;
    if (largo < paso * CRUCE_MINIMO && !repartida(casilla, etiqueta, largo)) continue;
    rejilla.numeros[casilla] = etiqueta + 1;
    largos.set(casilla, largo);
  }
  // Donde la linea quedo de dos casillas de grueso sobra la que menos cruza.
  for (let casilla = 0; casilla < ancho * (alto - 1); casilla++) {
    if (casilla % ancho === ancho - 1) continue;
    const bloque = [casilla, casilla + 1, casilla + ancho, casilla + ancho + 1];
    if (!bloque.every((c) => largos.has(c))) continue;
    const sobra = bloque
      .sort((a, b) => largos.get(a)! - largos.get(b)!)
      .find((c) => vecinos(rejilla, c).some((v) => !largos.has(v) && antes[v] === antes[c]));
    if (sobra === undefined) continue;
    largos.delete(sobra);
    rejilla.numeros[sobra] = antes[sobra]!;
  }
  for (const zona of buscarZonas({ ancho, alto, numeros: antes })) {
    const tapadas = zona.filter((casilla) => largos.has(casilla) && delgadas.has(casilla));
    if (zona.length > PARTE_PEQUENA || tapadas.length < zona.length * TAPADO_MAXIMO) continue;
    for (const casilla of tapadas) {
      if (!esInterior(rejilla, casilla)) continue;
      rejilla.numeros[casilla] = antes[casilla]!;
      largos.delete(casilla);
    }
  }
  return new Set(largos.keys());
}

interface Mancha {
  etiqueta: number;
  pixeles: number;
  /** Medidas en casillas. */
  ancho: number;
  alto: number;
  llena: boolean;
  /** Pixeles de la mancha en cada casilla. */
  casillas: Map<number, number>;
}

/** Manchas de un color, compactas y de hasta un par de casillas. */
function buscarManchas(
  etiquetas: Uint8Array,
  anchoImagen: number,
  { x, y, paso, ancho, alto }: Cuadricula,
  areaMinima: number,
): Mancha[] {
  const manchas: Mancha[] = [];
  recorrerManchas(etiquetas, anchoImagen, (cola, fin) => {
    if (fin < paso * paso * areaMinima || fin > (paso * MANCHA_MAXIMA) ** 2) return;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = 0;
    let y1 = 0;
    const casillas = new Map<number, number>();
    for (let k = 0; k < fin; k++) {
      const px = cola[k]! % anchoImagen;
      const py = (cola[k]! - px) / anchoImagen;
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px + 1);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py + 1);
      const columna = Math.floor((px + 0.5 - x) / paso);
      const fila = Math.floor((py + 0.5 - y) / paso);
      if (columna < 0 || fila < 0 || columna >= ancho || fila >= alto) continue;
      const casilla = fila * ancho + columna;
      casillas.set(casilla, (casillas.get(casilla) ?? 0) + 1);
    }
    const lleno = fin / ((x1 - x0) * (y1 - y0));
    if (lleno < 0.45 || Math.max(x1 - x0, y1 - y0) > paso * MANCHA_MAXIMA) return;
    manchas.push({
      etiqueta: etiquetas[cola[0]!]!,
      pixeles: fin,
      ancho: Math.max(1, Math.round((x1 - x0) / paso)),
      alto: Math.max(1, Math.round((y1 - y0) / paso)),
      llena: lleno >= MANCHA_LLENA,
      casillas,
    });
  });
  return manchas.sort((a, b) => b.pixeles - a.pixeles);
}

/** Casillas que conserva un detalle cuando otro mas pequeno se dibuja encima. */
function loQueConserva(casillas: number): number {
  return Math.ceil(casillas * (casillas > 4 ? 0.6 : 0.5));
}

/** Casillas del rectangulo del tamano de la mancha que mejor la cubre; null si toca el borde. */
function ubicarMancha(rejilla: Rejilla, { ancho, alto, casillas }: Mancha): number[] | null {
  let mejor: number[] | null = null;
  let mayor = 0;
  const probadas = new Set<number>();
  for (const casilla of casillas.keys()) {
    for (let dy = 0; dy < alto; dy++) {
      for (let dx = 0; dx < ancho; dx++) {
        const inicio = casilla - dy * rejilla.ancho - dx;
        if ((casilla % rejilla.ancho) - dx < 0 || inicio < 0 || probadas.has(inicio)) continue;
        probadas.add(inicio);
        const lista: number[] = [];
        for (let k = 0; k < ancho * alto; k++) {
          lista.push(inicio + Math.floor(k / ancho) * rejilla.ancho + (k % ancho));
        }
        const cubierto = lista.reduce((suma, c) => suma + (casillas.get(c) ?? 0), 0);
        if (cubierto > mayor) {
          mayor = cubierto;
          mejor = lista;
        }
      }
    }
  }
  return mejor?.every((casilla) => esInterior(rejilla, casilla)) ? mejor : null;
}

/**
 * Devuelve a la rejilla las manchas pequenas y distintas de lo que las rodea (ojos, narices) que
 * perdieron la votacion. Modifica la rejilla y devuelve las casillas que no se deben limpiar.
 */
export function rescatarDetalles(
  etiquetas: Uint8Array,
  anchoImagen: number,
  cuadricula: Cuadricula,
  rejilla: Rejilla,
  colores: readonly Color[],
  soloImportantes: boolean,
): Set<number> {
  const contraste = soloImportantes ? ALTO_CONTRASTE : CONTRASTE_EXTRA;
  const areaMinima = soloImportantes ? MANCHA_MINIMA : MANCHA_MINIMA_EXTRA;
  /** Casilla protegida y todas las de su mancha: una pupila puede tomar parte del ojo, no el ojo. */
  const duenas = new Map<number, { quedan: number; minimo: number }>();
  const { numeros } = rejilla;
  for (const mancha of buscarManchas(etiquetas, anchoImagen, cuadricula, areaMinima)) {
    const numero = mancha.etiqueta + 1;
    const suyas = [...mancha.casillas.keys()].filter((casilla) => numeros[casilla] === numero);
    const puede = (casilla: number): boolean => {
      const actual = numeros[casilla]!;
      if (actual === numero) return true;
      const duena = duenas.get(casilla);
      if (actual === 0 || (duena && duena.quedan <= duena.minimo)) return false;
      const minimo =
        soloImportantes && duena && duena.quedan <= 4
          ? Math.max(contraste, CONTRASTE_OJO)
          : contraste;
      return diferencia(colores[actual - 1]!.lab, colores[numero - 1]!.lab) >= minimo;
    };
    const cabe = (lista: number[] | null): lista is number[] =>
      lista !== null &&
      lista.every(puede) &&
      lista.every((c) => {
        const duena = duenas.get(c);
        const tomadas = lista.filter((otra) => duenas.get(otra) === duena).length;
        return !duena || duena.quedan - tomadas >= duena.minimo;
      });
    const completa = mancha.llena || suyas.length === 0 ? ubicarMancha(rejilla, mancha) : null;
    const sueltas = [...mancha.casillas]
      .filter(([casilla, n]) => n >= mancha.pixeles * 0.25 && esInterior(rejilla, casilla))
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .map(([casilla]) => [casilla]);
    const destino = [completa, ...(suyas.length === 0 ? sueltas : [])].find(cabe);
    if (!destino) {
      const grupo = { quedan: suyas.length, minimo: loQueConserva(suyas.length) };
      for (const casilla of suyas) duenas.set(casilla, grupo);
      continue;
    }
    const grupo = { quedan: destino.length, minimo: loQueConserva(destino.length) };
    for (const casilla of destino) {
      const anterior = duenas.get(casilla);
      if (anterior) anterior.quedan--;
      duenas.set(casilla, grupo);
      numeros[casilla] = numero;
    }
    for (const casilla of suyas) {
      if (destino.includes(casilla)) continue;
      const alrededor = vecinos(rejilla, casilla).map((v) => numeros[v]!);
      const otros = alrededor.filter((n) => n !== 0 && n !== numero);
      const repetidos = (n: number): number => otros.filter((otro) => otro === n).length;
      const relevo = otros.sort((a, b) => repetidos(b) - repetidos(a))[0];
      if (relevo !== undefined) numeros[casilla] = relevo;
    }
  }
  return new Set(duenas.keys());
}

const MUESTRAS_ESPEJO = 8;
const PARECIDO_ESPEJO = 0.8;
/** Un ojo a medio tapar se parece al otro, pero no se debe copiar encima. */
const PARECIDO_DETALLE = 0.95;

/** Copia la mitad izquierda en la derecha donde la imagen misma es simetrica. */
export function igualarMitades(
  rejilla: Rejilla,
  etiquetas: Uint8Array,
  anchoImagen: number,
  { x, y, paso, ancho, alto }: Cuadricula,
  protegidas: Set<number>,
  { x: eje, exacto }: Eje,
): void {
  const suma = Math.round((2 * (eje - x)) / paso) - 1;
  if (Math.abs((2 * (eje - x)) / paso - 1 - suma) > 0.02) return;
  const altoImagen = etiquetas.length / anchoImagen;
  const leer = (px: number, py: number): number =>
    px >= 0 && py >= 0 && px < anchoImagen && py < altoImagen
      ? etiquetas[Math.floor(py) * anchoImagen + Math.floor(px)]!
      : SIN_COLOR;
  for (let fila = 0; fila < alto; fila++) {
    for (let columna = 0; columna < suma / 2; columna++) {
      if (suma - columna >= ancho) continue;
      let iguales = 0;
      for (let i = 0; i < MUESTRAS_ESPEJO; i++) {
        for (let j = 0; j < MUESTRAS_ESPEJO; j++) {
          const dx = (columna + (j + 0.5) / MUESTRAS_ESPEJO) * paso;
          const py = y + (fila + (i + 0.5) / MUESTRAS_ESPEJO) * paso;
          if (leer(x + dx, py) === leer(x + (suma + 1) * paso - dx, py)) iguales++;
        }
      }
      const izquierda = fila * ancho + columna;
      const derecha = fila * ancho + suma - columna;
      const detalle = !exacto && protegidas.has(izquierda) !== protegidas.has(derecha);
      const minimo = detalle ? PARECIDO_DETALLE : PARECIDO_ESPEJO;
      if (iguales < minimo * MUESTRAS_ESPEJO ** 2) continue;
      rejilla.numeros[derecha] = rejilla.numeros[izquierda]!;
      if (protegidas.has(izquierda)) protegidas.add(derecha);
      else protegidas.delete(derecha);
    }
  }
}
