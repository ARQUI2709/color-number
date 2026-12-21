import type { PixelesRGBA } from './convertir';
import { diferencia, labARgb, rgbAHex, rgbALab, type Lab } from './lab';

export interface Color {
  hex: string;
  lab: Lab;
}

export const SIN_COLOR = 255;

const GRUPOS = 32;
const VUELTAS = 12;
const SEMILLA = 20261221;
/** Por debajo de esta diferencia, dos grupos son el mismo color con ruido. */
const MISMO_COLOR = 8;
const SUAVE = 24;
/** Cajas de color de 5 bits por canal, para no agrupar un millon de pixeles. */
const CAJAS = 1 << 15;

export function crearColor(lab: Lab): Color {
  const rgb = labARgb(lab);
  return { hex: rgbAHex(rgb), lab: rgbALab(...rgb) };
}

/** Numeros pseudoaleatorios repetibles (mulberry32). */
function crearAzar(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function masCercano(lab: Lab, opciones: readonly Lab[]): number {
  let mejor = 0;
  let minima = Infinity;
  for (let i = 0; i < opciones.length; i++) {
    const distancia = diferencia(lab, opciones[i]!);
    if (distancia < minima) {
      minima = distancia;
      mejor = i;
    }
  }
  return mejor;
}

/** Agrupacion k-means en Lab, con semilla fija. */
function buscarCentros(labs: Lab[], pesos: number[]): Lab[] {
  const azar = crearAzar(SEMILLA);
  const centros: Lab[] = [];
  const lejania = labs.map(() => 1e4);
  while (centros.length < GRUPOS) {
    const puntajes = pesos.map((peso, i) => peso * lejania[i]!);
    let resto = azar() * puntajes.reduce((a, b) => a + b, 0);
    if (resto === 0) break;
    const elegido = puntajes.findIndex((puntaje) => (resto -= puntaje) < 0);
    const centro = labs[Math.max(0, elegido)]!;
    centros.push(centro);
    labs.forEach((lab, i) => {
      lejania[i] = Math.min(lejania[i]!, diferencia(lab, centro) ** 2);
    });
  }
  for (let vuelta = 0; vuelta < VUELTAS; vuelta++) {
    const sumas = centros.map(() => ({ l: 0, a: 0, b: 0, peso: 0 }));
    labs.forEach((lab, i) => {
      const suma = sumas[masCercano(lab, centros)]!;
      const peso = pesos[i]!;
      suma.l += lab[0] * peso;
      suma.a += lab[1] * peso;
      suma.b += lab[2] * peso;
      suma.peso += peso;
    });
    sumas.forEach(({ l, a, b, peso }, i) => {
      if (peso > 0) centros[i] = [l / peso, a / peso, b / peso];
    });
  }
  return centros;
}

/**
 * El borde suavizado entre blanco y negro es gris, y ese gris no es del dibujo: cada pixel que
 * mezcla los colores de sus dos lados toma el mas parecido de los dos.
 */
function limpiarBordes(
  etiquetas: Uint8Array,
  ancho: number,
  datos: Uint8ClampedArray,
  lisos: Uint8Array,
): void {
  const originales = etiquetas.slice();
  const separar = (a: number, b: number): number =>
    Math.abs(datos[a * 4]! - datos[b * 4]!) +
    Math.abs(datos[a * 4 + 1]! - datos[b * 4 + 1]!) +
    Math.abs(datos[a * 4 + 2]! - datos[b * 4 + 2]!);
  for (let p = 0; p < etiquetas.length; p++) {
    if (originales[p] === SIN_COLOR || lisos[p]) continue;
    const x = p % ancho;
    let mayor = SUAVE;
    for (const salto of [1, ancho]) {
      if (
        salto === 1 ? x < 2 || x > ancho - 3 : p < 2 * ancho || p >= etiquetas.length - 2 * ancho
      ) {
        continue;
      }
      const antes = lisos[p - salto] ? p - salto : p - 2 * salto;
      const despues = lisos[p + salto] ? p + salto : p + 2 * salto;
      if (originales[antes] === SIN_COLOR || originales[despues] === SIN_COLOR) {
        const dentro = originales[antes] === SIN_COLOR ? despues : antes;
        if (mayor === SUAVE && lisos[dentro]) etiquetas[p] = originales[dentro]!;
        continue;
      }
      const total = separar(antes, despues);
      const haciaAntes = separar(p, antes);
      const haciaDespues = separar(p, despues);
      if (total <= mayor || haciaAntes + haciaDespues > total + SUAVE) continue;
      mayor = total;
      etiquetas[p] = originales[haciaAntes < haciaDespues ? antes : despues]!;
    }
  }
}

/**
 * Reduce los pixeles de la figura a unos pocos colores. Cada grupo toma su tono mas repetido,
 * no el promedio, asi los colores planos salen intactos.
 */
export function agruparColores(
  { ancho, datos }: PixelesRGBA,
  figura: Uint8Array,
  bordesSuaves: boolean,
): { colores: Color[]; etiquetas: Uint8Array } {
  const total = figura.length;
  const cantidad = new Float64Array(CAJAS);
  const planos = new Float64Array(CAJAS);
  const sumas = new Float64Array(CAJAS * 3);
  const caja = (i: number): number =>
    ((datos[i]! >> 3) << 10) | ((datos[i + 1]! >> 3) << 5) | (datos[i + 2]! >> 3);
  const parecidos = (i: number, j: number): boolean =>
    Math.abs(datos[i]! - datos[j]!) +
      Math.abs(datos[i + 1]! - datos[j + 1]!) +
      Math.abs(datos[i + 2]! - datos[j + 2]!) <
    SUAVE;
  // Los bordes suavizados mezclan dos colores y crearian tonos que no existen.
  const esPlano = (p: number): boolean => {
    const x = p % ancho;
    if (x === 0 || x === ancho - 1 || p < ancho || p >= total - ancho) return false;
    const i = p * 4;
    const salto = ancho * 4;
    return (
      parecidos(i, i - 4) &&
      parecidos(i, i + 4) &&
      parecidos(i, i - salto) &&
      parecidos(i, i + salto)
    );
  };
  const lisos = new Uint8Array(total);
  let totalFigura = 0;
  let totalPlanos = 0;
  for (let p = 0; p < total; p++) {
    if (!figura[p]) continue;
    const i = p * 4;
    const c = caja(i);
    cantidad[c]!++;
    totalFigura++;
    sumas[c * 3]! += datos[i]!;
    sumas[c * 3 + 1]! += datos[i + 1]!;
    sumas[c * 3 + 2]! += datos[i + 2]!;
    if (bordesSuaves && esPlano(p)) {
      lisos[p] = 1;
      planos[c]!++;
      totalPlanos++;
    }
  }
  // Una foto con textura casi no tiene partes planas: ahi cuentan todos los pixeles.
  const conBordes = totalPlanos > totalFigura * 0.2;
  const conteo = conBordes ? planos : cantidad;

  const cajas: number[] = [];
  const labs: Lab[] = [];
  cantidad.forEach((n, c) => {
    if (n === 0) return;
    const medio = (canal: number): number => Math.round(sumas[c * 3 + canal]! / n);
    cajas.push(c);
    labs.push(rgbALab(medio(0), medio(1), medio(2)));
  });
  const pesos = cajas.map((c) => conteo[c]!);
  // La raiz evita que un color enorme deje sin grupo a los detalles pequenos.
  const centros = buscarCentros(labs, pesos.map(Math.sqrt));

  const grupoDeCaja = labs.map((lab) => masCercano(lab, centros));
  const grupos = centros.map((lab) => ({ peso: 0, mayor: 0, lab }));
  labs.forEach((lab, i) => {
    const grupo = grupos[grupoDeCaja[i]!]!;
    const peso = pesos[i]!;
    grupo.peso += peso;
    if (peso > grupo.mayor) {
      grupo.mayor = peso;
      grupo.lab = lab;
    }
  });

  // De mayor a menor: cada grupo se une al mas parecido de los que ya quedaron.
  const colores: Color[] = [];
  const colorDeGrupo = grupos.map(() => 0);
  const orden = grupos.map((_, i) => i).sort((a, b) => grupos[b]!.peso - grupos[a]!.peso || a - b);
  for (const g of orden) {
    const { lab, peso } = grupos[g]!;
    const opciones = colores.map((color) => color.lab);
    const cercano = masCercano(lab, opciones);
    const existe = opciones.length > 0;
    if (existe && (peso === 0 || diferencia(opciones[cercano]!, lab) < MISMO_COLOR)) {
      colorDeGrupo[g] = cercano;
    } else {
      colorDeGrupo[g] = colores.push(crearColor(lab)) - 1;
    }
  }

  const etiquetaDeCaja = new Uint8Array(CAJAS);
  cajas.forEach((c, i) => (etiquetaDeCaja[c] = colorDeGrupo[grupoDeCaja[i]!]!));
  const etiquetas = new Uint8Array(total).fill(SIN_COLOR);
  for (let p = 0; p < total; p++) if (figura[p]) etiquetas[p] = etiquetaDeCaja[caja(p * 4)]!;
  if (conBordes) limpiarBordes(etiquetas, ancho, datos, lisos);
  return { colores, etiquetas };
}
