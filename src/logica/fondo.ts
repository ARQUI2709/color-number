import { SIN_COLOR } from './agrupar';
import type { PixelesRGBA } from './convertir';
import { buscarLimites } from './cuadricula';
import { recorrerManchas } from './manchas';
import { diferencia, labARgb, rgbALab, type Lab } from './lab';

const ALFA_MINIMO = 128;
/** Con menos transparencia que esto (esquinas redondeadas), el fondo sigue siendo un color. */
const TRANSPARENCIA_DE_FONDO = 0.05;
/** Parte minima del borde que debe ocupar un color para tomarlo como fondo. */
const BORDE_MINIMO = 0.15;
const PARECIDO = 10;
/** Un degradado se aleja del color inicial, pero solo poco a poco. */
const PARECIDO_DEGRADADO = 25;
const PASO_DEGRADADO = 2;
/** Parte de abajo de la figura donde puede haber sombra, y altura maxima de esta. */
const PIE = 0.25;
const ALTO_SOMBRA = 0.16;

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

/** Borra la sombra del piso: una mancha ancha y baja, al pie, del color del fondo oscurecido. */
function quitarSombra(
  ancho: number,
  alto: number,
  datos: Uint8ClampedArray,
  figura: Uint8Array,
  fondos: readonly Lab[],
): void {
  const caja = buscarLimites(figura, ancho, alto);
  if (!caja) return;
  const altura = caja.y1 - caja.y0;
  const desde = Math.floor(caja.y1 - altura * PIE) * ancho;
  for (const fondo of fondos) {
    const claro = labARgb(fondo);
    if (Math.min(...claro) < 40) continue;
    const marcas = new Uint8Array(figura.length).fill(SIN_COLOR);
    for (let i = Math.max(0, desde); i < figura.length; i++) {
      if (!figura[i]) continue;
      const r = datos[i * 4]! / claro[0];
      const g = datos[i * 4 + 1]! / claro[1];
      const b = datos[i * 4 + 2]! / claro[2];
      const mayor = Math.max(r, g, b);
      const menor = Math.min(r, g, b);
      if (mayor - menor < 0.08 && menor > 0.55 && mayor < 0.98) marcas[i] = 0;
    }
    recorrerManchas(marcas, ancho, (cola, fin) => {
      let x0 = ancho;
      let x1 = 0;
      let y0 = alto;
      let y1 = 0;
      let contacto = 0;
      for (let k = 0; k < fin; k++) {
        const i = cola[k]!;
        const x = i % ancho;
        const y = (i - x) / ancho;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        const alFondo =
          (x > 0 && !figura[i - 1]) ||
          (x < ancho - 1 && !figura[i + 1]) ||
          !figura[i - ancho] ||
          (y < alto - 1 && !figura[i + ancho]);
        if (alFondo) contacto++;
      }
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      if (h > altura * ALTO_SOMBRA || w < h * 2 || contacto < w * 0.6) return;
      for (let k = 0; k < fin; k++) figura[cola[k]!] = 0;
    });
  }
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

  const conocidos = new Map<number, Lab>();
  const lab = (i: number): Lab => {
    const r = datos[i * 4]!;
    const g = datos[i * 4 + 1]!;
    const b = datos[i * 4 + 2]!;
    const clave = (r << 16) | (g << 8) | b;
    let color = conocidos.get(clave);
    if (!color) conocidos.set(clave, (color = rgbALab(r, g, b)));
    return color;
  };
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
  quitarSombra(ancho, alto, datos, figura, fondos);
  return true;
}
