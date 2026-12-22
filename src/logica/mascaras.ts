/** Mascaras de pixeles (1 = dentro), fila por fila. */

/**
 * Distancia euclidea al cuadrado de cada pixel a la semilla mas cercana, y cual es esa semilla
 * (-1 si no hay ninguna). Exacta, en tiempo lineal (Felzenszwalb y Huttenlocher, 2012).
 */
export function transformarDistancia(
  semillas: Uint8Array,
  ancho: number,
  alto: number,
): { d2: Float64Array; cerca: Int32Array } {
  const total = ancho * alto;
  const INFINITO = 1e20;
  // Primero por columnas: distancia y fila de la semilla mas cercana en la misma columna.
  const columna = new Float64Array(total);
  const filaCercana = new Int32Array(total).fill(-1);
  for (let x = 0; x < ancho; x++) {
    let ultima = -1;
    for (let y = 0; y < alto; y++) {
      if (semillas[y * ancho + x]) ultima = y;
      filaCercana[y * ancho + x] = ultima;
    }
    ultima = -1;
    for (let y = alto - 1; y >= 0; y--) {
      const p = y * ancho + x;
      if (semillas[p]) ultima = y;
      const arriba = filaCercana[p]!;
      if (ultima >= 0 && (arriba < 0 || ultima - y < y - arriba)) filaCercana[p] = ultima;
      const f = filaCercana[p]!;
      columna[p] = f < 0 ? INFINITO : (f - y) * (f - y);
    }
  }
  // Luego por filas: envolvente inferior de parabolas.
  const d2 = new Float64Array(total);
  const cerca = new Int32Array(total).fill(-1);
  const v = new Int32Array(ancho);
  const z = new Float64Array(ancho + 1);
  for (let y = 0; y < alto; y++) {
    const fila = y * ancho;
    let k = -1;
    for (let q = 0; q < ancho; q++) {
      const fq = columna[fila + q]!;
      if (fq >= INFINITO) continue;
      let s = -Infinity;
      while (k >= 0) {
        const r = v[k]!;
        s = (fq + q * q - (columna[fila + r]! + r * r)) / (2 * (q - r));
        if (s > z[k]!) break;
        k--;
      }
      k++;
      v[k] = q;
      z[k] = k === 0 ? -Infinity : s;
      z[k + 1] = Infinity;
    }
    if (k < 0) {
      for (let q = 0; q < ancho; q++) d2[fila + q] = INFINITO;
      continue;
    }
    let j = 0;
    for (let q = 0; q < ancho; q++) {
      while (z[j + 1]! < q) j++;
      const r = v[j]!;
      d2[fila + q] = (q - r) * (q - r) + columna[fila + r]!;
      cerca[fila + q] = filaCercana[fila + r]! * ancho + r;
    }
  }
  return { d2, cerca };
}

/** Pixeles a distancia `radio` o menos de la mascara (dilatacion con un disco). */
export function dilatar(
  mascara: Uint8Array,
  ancho: number,
  alto: number,
  radio: number,
): Uint8Array {
  const { d2 } = transformarDistancia(mascara, ancho, alto);
  const salida = new Uint8Array(mascara.length);
  for (let p = 0; p < salida.length; p++) salida[p] = d2[p]! <= radio * radio ? 1 : 0;
  return salida;
}

/** Quita lo que no cabe en un disco de `radio` (apertura morfologica). */
export function abrir(mascara: Uint8Array, ancho: number, alto: number, radio: number): Uint8Array {
  const fuera = mascara.map((m) => (m ? 0 : 1));
  const { d2 } = transformarDistancia(fuera, ancho, alto);
  const nucleo = new Uint8Array(mascara.length);
  for (let p = 0; p < nucleo.length; p++) nucleo[p] = d2[p]! > radio * radio ? 1 : 0;
  const abierta = dilatar(nucleo, ancho, alto, radio);
  for (let p = 0; p < abierta.length; p++) abierta[p] = abierta[p]! & mascara[p]!;
  return abierta;
}

/** Borra los grupos de pixeles contiguos (4 vecinos) de menos de `minimo` pixeles. */
export function quitarPequenas(mascara: Uint8Array, ancho: number, minimo: number): Uint8Array {
  return filtrarManchas(mascara, ancho, (pixeles) => pixeles >= minimo);
}

/** Conserva solo los grupos contiguos (4 vecinos) que `conservar` acepta por tamano y caja. */
export function filtrarManchas(
  mascara: Uint8Array,
  ancho: number,
  conservar: (pixeles: number, anchoCaja: number, altoCaja: number) => boolean,
): Uint8Array {
  const salida = mascara.slice();
  const vistas = new Uint8Array(mascara.length);
  const cola = new Int32Array(mascara.length);
  for (let i = 0; i < mascara.length; i++) {
    if (!mascara[i] || vistas[i]) continue;
    vistas[i] = 1;
    cola[0] = i;
    let fin = 1;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < fin; k++) {
      const p = cola[k]!;
      const x = p % ancho;
      const y = (p - x) / ancho;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      const vecinos = [x > 0 ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1, p - ancho, p + ancho];
      for (const q of vecinos) {
        if (q < 0 || q >= mascara.length || !mascara[q] || vistas[q]) continue;
        vistas[q] = 1;
        cola[fin++] = q;
      }
    }
    if (!conservar(fin, x1 - x0 + 1, y1 - y0 + 1)) {
      for (let k = 0; k < fin; k++) salida[cola[k]!] = 0;
    }
  }
  return salida;
}

/**
 * Adelgaza a lineas de un pixel sin cortarlas (Zhang y Suen, 1984). Las lineas que quedan
 * siguen unidas por lados o esquinas. Los pixeles de `fijos` no se borran nunca.
 */
export function adelgazar(
  mascara: Uint8Array,
  ancho: number,
  alto: number,
  fijos?: Uint8Array,
): Uint8Array {
  const m = mascara.slice();
  const en = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= ancho || y >= alto ? 0 : m[y * ancho + x]!;
  const borrar: number[] = [];
  for (let cambio = true; cambio;) {
    cambio = false;
    for (let paso = 0; paso < 2; paso++) {
      borrar.length = 0;
      for (let y = 0; y < alto; y++) {
        for (let x = 0; x < ancho; x++) {
          if (!m[y * ancho + x] || fijos?.[y * ancho + x]) continue;
          // Vecinos en orden: arriba y luego en el sentido del reloj.
          const p2 = en(x, y - 1);
          const p3 = en(x + 1, y - 1);
          const p4 = en(x + 1, y);
          const p5 = en(x + 1, y + 1);
          const p6 = en(x, y + 1);
          const p7 = en(x - 1, y + 1);
          const p8 = en(x - 1, y);
          const p9 = en(x - 1, y - 1);
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;
          const a =
            Number(!p2 && p3) +
            Number(!p3 && p4) +
            Number(!p4 && p5) +
            Number(!p5 && p6) +
            Number(!p6 && p7) +
            Number(!p7 && p8) +
            Number(!p8 && p9) +
            Number(!p9 && p2);
          if (a !== 1) continue;
          if (paso === 0 ? p2 * p4 * p6 || p4 * p6 * p8 : p2 * p4 * p8 || p2 * p6 * p8) continue;
          borrar.push(y * ancho + x);
        }
      }
      for (const p of borrar) m[p] = 0;
      if (borrar.length > 0) cambio = true;
    }
  }
  return m;
}
