export type Lab = readonly [number, number, number];
export type RGB = readonly [number, number, number];

const BLANCO_X = 0.95047;
const BLANCO_Z = 1.08883;

const LINEAL = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

function comprimir(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

function expandir(t: number): number {
  return t > 0.206893 ? t ** 3 : (t - 16 / 116) / 7.787;
}

/** Los canales deben ser enteros de 0 a 255. */
export function rgbALab(r: number, g: number, b: number): Lab {
  const rl = LINEAL[r]!;
  const gl = LINEAL[g]!;
  const bl = LINEAL[b]!;
  const x = comprimir((0.4124 * rl + 0.3576 * gl + 0.1805 * bl) / BLANCO_X);
  const y = comprimir(0.2126 * rl + 0.7152 * gl + 0.0722 * bl);
  const z = comprimir((0.0193 * rl + 0.1192 * gl + 0.9505 * bl) / BLANCO_Z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Los colores que no caben en la pantalla se recortan al limite de cada canal. */
export function labARgb([l, a, b]: Lab): RGB {
  const fy = (l + 16) / 116;
  const x = expandir(fy + a / 500) * BLANCO_X;
  const y = expandir(fy);
  const z = expandir(fy - b / 200) * BLANCO_Z;
  const canal = (lineal: number): number => {
    const c = Math.min(1, Math.max(0, lineal));
    return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
  };
  return [
    canal(3.2406 * x - 1.5372 * y - 0.4986 * z),
    canal(-0.9689 * x + 1.8758 * y + 0.0415 * z),
    canal(0.0557 * x - 0.204 * y + 1.057 * z),
  ];
}

export function rgbAHex([r, g, b]: RGB): string {
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0').toUpperCase()}`;
}

/** Que tan distintos se ven dos colores: hasta 2 no se nota; 100 es de negro a blanco. */
export function diferencia(a: Lab, b: Lab): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

const GRADO = Math.PI / 180;
const VEINTICINCO_7 = 25 ** 7;

/**
 * Diferencia CIEDE2000 (Sharma, Wu y Dalal, 2005): se parece mas a lo que ve el ojo que la
 * distancia en Lab, sobre todo en azules y grises. `kL` menor que 1 da mas peso a la luz.
 */
export function diferencia2000(uno: Lab, otro: Lab, kL = 1): number {
  const [l1, a1, b1] = uno;
  const [l2, a2, b2] = otro;
  const cMedio = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(cMedio ** 7 / (cMedio ** 7 + VEINTICINCO_7)));
  const ap1 = (1 + g) * a1;
  const ap2 = (1 + g) * a2;
  const c1 = Math.hypot(ap1, b1);
  const c2 = Math.hypot(ap2, b2);
  const tono = (b: number, a: number): number => {
    if (a === 0 && b === 0) return 0;
    const h = Math.atan2(b, a) / GRADO;
    return h < 0 ? h + 360 : h;
  };
  const h1 = tono(b1, ap1);
  const h2 = tono(b2, ap2);
  const sinTono = c1 * c2 === 0;
  let dh = sinTono ? 0 : h2 - h1;
  if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dL = l2 - l1;
  const dC = c2 - c1;
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * GRADO);
  const lm = (l1 + l2) / 2;
  const cm = (c1 + c2) / 2;
  let hm = h1 + h2;
  if (!sinTono) {
    if (Math.abs(h1 - h2) <= 180) hm /= 2;
    else hm = hm < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
  }
  const t =
    1 -
    0.17 * Math.cos((hm - 30) * GRADO) +
    0.24 * Math.cos(2 * hm * GRADO) +
    0.32 * Math.cos((3 * hm + 6) * GRADO) -
    0.2 * Math.cos((4 * hm - 63) * GRADO);
  const giro = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const rc = 2 * Math.sqrt(cm ** 7 / (cm ** 7 + VEINTICINCO_7));
  const sl = 1 + (0.015 * (lm - 50) ** 2) / Math.sqrt(20 + (lm - 50) ** 2);
  const sc = 1 + 0.045 * cm;
  const sh = 1 + 0.015 * cm * t;
  const rt = -Math.sin(2 * giro * GRADO) * rc;
  const fl = dL / (kL * sl);
  const fc = dC / sc;
  const fh = dH / sh;
  return Math.sqrt(fl * fl + fc * fc + fh * fh + rt * fc * fh);
}
