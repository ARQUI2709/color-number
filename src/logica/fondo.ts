import type { PixelesRGBA } from './convertir';
import { diferencia, rgbALab, type Lab } from './lab';

const ALFA_MINIMO = 128;
/** Con menos transparencia que esto (esquinas redondeadas), el fondo sigue siendo un color. */
const TRANSPARENCIA_DE_FONDO = 0.05;
/** Parte minima del borde que debe ocupar un color para tomarlo como fondo. */
const BORDE_MINIMO = 0.15;
const PARECIDO = 10;
/** Un degradado se aleja del color inicial, pero solo poco a poco. */
const PARECIDO_DEGRADADO = 25;
const PASO_DEGRADADO = 2;

/** 1 donde la imagen no es transparente. */
export function buscarOpacos({ datos }: PixelesRGBA): Uint8Array {
  const opacos = new Uint8Array(datos.length / 4);
  for (let i = 0; i < opacos.length; i++) opacos[i] = datos[i * 4 + 3]! >= ALFA_MINIMO ? 1 : 0;
  return opacos;
}

function coloresDelBorde(borde: Lab[]): Lab[] {
  const colores: Lab[] = [];
  let resto = borde;
  while (colores.length < 4) {
    const grupos = new Map<string, Lab[]>();
    for (const color of resto) {
      const clave = color.map((c) => Math.round(c / 8)).join();
      const grupo = grupos.get(clave);
      if (grupo) grupo.push(color);
      else grupos.set(clave, [color]);
    }
    const mayor = [...grupos.values()].sort((a, b) => b.length - a.length)[0];
    if (!mayor) break;
    const medio = (canal: 0 | 1 | 2): number =>
      mayor.reduce((suma, color) => suma + color[canal], 0) / mayor.length;
    const fondo: Lab = [medio(0), medio(1), medio(2)];
    const distintos = resto.filter((color) => diferencia(color, fondo) >= PARECIDO);
    if (resto.length - distintos.length < borde.length * BORDE_MINIMO) break;
    colores.push(fondo);
    resto = distintos;
  }
  return colores;
}

/**
 * Borra de `figura` el fondo, desde los bordes hacia adentro. Devuelve false si el borde
 * no tiene un color claro de fondo y no borro nada.
 */
export function quitarFondo({ ancho, alto, datos }: PixelesRGBA, figura: Uint8Array): boolean {
  const total = ancho * alto;
  let opacos = 0;
  for (const opaco of figura) opacos += opaco;
  if (total - opacos > total * TRANSPARENCIA_DE_FONDO) return true;

  const lab = (i: number): Lab => rgbALab(datos[i * 4]!, datos[i * 4 + 1]!, datos[i * 4 + 2]!);
  const esBorde = (i: number): boolean => {
    const x = i % ancho;
    if (x === 0 || x === ancho - 1 || i < ancho || i >= total - ancho) return true;
    return !(figura[i - 1] && figura[i + 1] && figura[i - ancho] && figura[i + ancho]);
  };
  const borde: number[] = [];
  for (let i = 0; i < total; i++) if (figura[i] && esBorde(i)) borde.push(i);

  const fondos = coloresDelBorde(borde.map(lab));
  if (fondos.length === 0) return false;
  const lejania = (color: Lab): number => {
    let minima = Infinity;
    for (const fondo of fondos) minima = Math.min(minima, diferencia(color, fondo));
    return minima;
  };

  const cola = new Int32Array(total);
  let fin = 0;
  const borrar = (i: number): void => {
    figura[i] = 0;
    cola[fin++] = i;
  };
  const revisar = (vecino: number, propio: Lab): void => {
    if (!figura[vecino]) return;
    const color = lab(vecino);
    const distancia = lejania(color);
    const degradado = distancia < PARECIDO_DEGRADADO && diferencia(color, propio) < PASO_DEGRADADO;
    if (distancia < PARECIDO || degradado) borrar(vecino);
  };
  for (const i of borde) if (lejania(lab(i)) < PARECIDO) borrar(i);
  for (let inicio = 0; inicio < fin; inicio++) {
    const i = cola[inicio]!;
    const x = i % ancho;
    const propio = lab(i);
    if (x > 0) revisar(i - 1, propio);
    if (x < ancho - 1) revisar(i + 1, propio);
    if (i >= ancho) revisar(i - ancho, propio);
    if (i + ancho < total) revisar(i + ancho, propio);
  }
  return true;
}
