import type { PixelesRGBA } from './convertir';

const ALFA_MINIMO = 128;
/** Suma de diferencias RGB con la que dos pixeles vecinos son del mismo color liso. */
const LISO = 12;
/** Vecinos (de 4) parecidos que hacen liso a un pixel: asi un borde limpio tambien cuenta. */
const VECINOS_LISO = 3;
/** Vueltas maximas por pixel y movimiento con el que se da por quieto. */
const VUELTAS = 5;
const QUIETO = 1;

/**
 * Parte de la figura con pixeles lisos (parecidos a 3 de sus 4 vecinos), sin la orilla de la
 * imagen. Un dibujo de colores planos pasa de 0.85 aun con bordes y JPEG; una foto, con
 * textura y grano, casi no tiene. 1 si no hay figura.
 */
export function medirLisos({ ancho, alto, datos }: PixelesRGBA, figura: Uint8Array): number {
  const parecidos = (i: number, j: number): boolean =>
    Math.abs(datos[i]! - datos[j]!) +
      Math.abs(datos[i + 1]! - datos[j + 1]!) +
      Math.abs(datos[i + 2]! - datos[j + 2]!) <
    LISO;
  const salto = ancho * 4;
  let enFigura = 0;
  let lisos = 0;
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const p = y * ancho + x;
      if (!figura[p]) continue;
      enFigura++;
      const i = p * 4;
      const iguales =
        Number(parecidos(i, i - 4)) +
        Number(parecidos(i, i + 4)) +
        Number(parecidos(i, i - salto)) +
        Number(parecidos(i, i + salto));
      if (iguales >= VECINOS_LISO) lisos++;
    }
  }
  return enFigura === 0 ? 1 : lisos / enFigura;
}

/** Colores del borde que se prueban como fondo, y diferencia RGB que aun es ese color. */
const MUESTRAS_BORDE = 64;
const PARECIDO_BORDE = 30;

/**
 * Parte del borde que ocupa su color mas repetido; lo transparente cuenta como un color. Un
 * fondo liso o recortado (estudio, papel, icono) da cerca de 1; una foto, menos de la mitad.
 */
export function medirBorde({ ancho, alto, datos }: PixelesRGBA): number {
  const borde: number[] = [];
  for (let x = 0; x < ancho; x++) borde.push(x, (alto - 1) * ancho + x);
  for (let y = 1; y < alto - 1; y++) borde.push(y * ancho, y * ancho + ancho - 1);
  const opacos = borde.map((p) => p * 4).filter((i) => datos[i + 3]! >= ALFA_MINIMO);
  let mayor = 1 - opacos.length / borde.length;
  for (let k = 0; k < Math.min(MUESTRAS_BORDE, opacos.length); k++) {
    const c = opacos[Math.floor((k * opacos.length) / MUESTRAS_BORDE)]!;
    let iguales = 0;
    for (const i of opacos) {
      const diferencia =
        Math.abs(datos[i]! - datos[c]!) +
        Math.abs(datos[i + 1]! - datos[c + 1]!) +
        Math.abs(datos[i + 2]! - datos[c + 2]!);
      if (diferencia < PARECIDO_BORDE) iguales++;
    }
    mayor = Math.max(mayor, iguales / borde.length);
  }
  return mayor;
}

/**
 * Reduce a `lado` pixeles por el lado mayor. Con `promediar`, cada pixel nuevo es el promedio
 * de los que cubre (quita grano en fotos); sin el, toma uno solo y no inventa tonos.
 */
export function reducir(imagen: PixelesRGBA, lado: number, promediar: boolean): PixelesRGBA {
  const { ancho, alto, datos } = imagen;
  const factor = Math.max(ancho, alto) / lado;
  if (factor <= 1) return imagen;
  const nuevoAncho = Math.max(1, Math.round(ancho / factor));
  const nuevoAlto = Math.max(1, Math.round(alto / factor));
  const destino = new Uint8ClampedArray(nuevoAncho * nuevoAlto * 4);
  for (let y = 0; y < nuevoAlto; y++) {
    const y0 = Math.floor((y * alto) / nuevoAlto);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * alto) / nuevoAlto));
    for (let x = 0; x < nuevoAncho; x++) {
      const hacia = (y * nuevoAncho + x) * 4;
      if (!promediar) {
        const desde =
          (Math.floor(((y + 0.5) * alto) / nuevoAlto) * ancho +
            Math.floor(((x + 0.5) * ancho) / nuevoAncho)) *
          4;
        for (let canal = 0; canal < 4; canal++) destino[hacia + canal] = datos[desde + canal]!;
        continue;
      }
      const x0 = Math.floor((x * ancho) / nuevoAncho);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * ancho) / nuevoAncho));
      // Solo los opacos dan color; la transparencia se decide por mayoria.
      let r = 0;
      let g = 0;
      let b = 0;
      let opacos = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * ancho + xx) * 4;
          if (datos[i + 3]! < ALFA_MINIMO) continue;
          r += datos[i]!;
          g += datos[i + 1]!;
          b += datos[i + 2]!;
          opacos++;
        }
      }
      const total = (y1 - y0) * (x1 - x0);
      if (opacos === 0) continue;
      destino[hacia] = r / opacos;
      destino[hacia + 1] = g / opacos;
      destino[hacia + 2] = b / opacos;
      destino[hacia + 3] = opacos * 2 >= total ? 255 : 0;
    }
  }
  return { ancho: nuevoAncho, alto: nuevoAlto, datos: destino };
}

/**
 * Aplana texturas (pelo, grano, hojas) sin mover los bordes: filtro "mean shift". Cada pixel
 * camina hacia el promedio de los vecinos cercanos de color parecido hasta quedarse quieto, y
 * toma ese color. Asi una zona con ruido queda de un solo tono y un borde marcado no se borra,
 * porque los pixeles del otro lado tienen otro color y no cuentan.
 * `radio` en pixeles; `rango` es la diferencia RGB maxima de un vecino que cuenta.
 */
export function suavizarFoto(imagen: PixelesRGBA, radio: number, rango: number): PixelesRGBA {
  const { ancho, alto, datos } = imagen;
  const salida = new Uint8ClampedArray(datos);
  const rango2 = rango * rango;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const p = (y * ancho + x) * 4;
      if (datos[p + 3]! < ALFA_MINIMO) continue;
      let cx = x;
      let cy = y;
      let r = datos[p]!;
      let g = datos[p + 1]!;
      let b = datos[p + 2]!;
      for (let vuelta = 0; vuelta < VUELTAS; vuelta++) {
        const ix = Math.round(cx);
        const iy = Math.round(cy);
        const xa = Math.max(0, ix - radio);
        const xb = Math.min(ancho - 1, ix + radio);
        const ya = Math.max(0, iy - radio);
        const yb = Math.min(alto - 1, iy + radio);
        let sx = 0;
        let sy = 0;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let n = 0;
        for (let yy = ya; yy <= yb; yy++) {
          let i = (yy * ancho + xa) * 4;
          for (let xx = xa; xx <= xb; xx++, i += 4) {
            if (datos[i + 3]! < ALFA_MINIMO) continue;
            const dr = datos[i]! - r;
            const dg = datos[i + 1]! - g;
            const db = datos[i + 2]! - b;
            if (dr * dr + dg * dg + db * db > rango2) continue;
            sx += xx;
            sy += yy;
            sr += datos[i]!;
            sg += datos[i + 1]!;
            sb += datos[i + 2]!;
            n++;
          }
        }
        if (n === 0) break;
        const nx = sx / n;
        const ny = sy / n;
        const nr = sr / n;
        const ng = sg / n;
        const nb = sb / n;
        const movimiento =
          Math.abs(nx - cx) +
          Math.abs(ny - cy) +
          Math.abs(nr - r) +
          Math.abs(ng - g) +
          Math.abs(nb - b);
        cx = nx;
        cy = ny;
        r = nr;
        g = ng;
        b = nb;
        if (movimiento <= QUIETO) break;
      }
      salida[p] = r;
      salida[p + 1] = g;
      salida[p + 2] = b;
    }
  }
  return { ancho, alto, datos: salida };
}
