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
