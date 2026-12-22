/** Cifras sobre los botones de color: negro, para que se lean en todos. */
const TINTA = '#000000';
const BLANCO = '#ffffff';

export function canales(hex: string): [number, number, number] {
  const valor = parseInt(hex.slice(1), 16);
  return [valor >> 16, (valor >> 8) & 255, valor & 255];
}

function luminancia(hex: string): number {
  const [r, g, b] = canales(hex).map((canal) => {
    const c = canal / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [la, lb] = [luminancia(a), luminancia(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Color de texto que mejor se lee sobre el fondo. */
export function textoSobre(fondo: string): string {
  return contraste(fondo, TINTA) >= contraste(fondo, BLANCO) ? TINTA : BLANCO;
}

export function oscurecer(hex: string, factor: number): string {
  return `rgb(${canales(hex)
    .map((canal) => Math.round(canal * factor))
    .join(', ')})`;
}

/** Extremos de los grises sin pintar: en el mas oscuro su numero aun se lee (3:1). */
const GRIS_OSCURO = 158;
const GRIS_CLARO = 244;

/**
 * Un gris por color, del mas oscuro al mas claro. Se reparten por orden y no por claridad:
 * asi la figura se entiende aunque todos los colores sean casi igual de claros.
 */
export function grisesDePaleta(paleta: readonly string[]): string[] {
  const claridad = paleta.map(luminancia);
  const orden = paleta.map((_, i) => i).sort((a, b) => claridad[a]! - claridad[b]!);
  const grises: string[] = [];
  orden.forEach((color, puesto) => {
    const parte = orden.length === 1 ? 1 : puesto / (orden.length - 1);
    const gris = Math.round(GRIS_OSCURO + parte * (GRIS_CLARO - GRIS_OSCURO));
    grises[color] = `#${gris.toString(16).repeat(3)}`;
  });
  return grises;
}

/** Cuadricula de todo el dibujo: un solo tono que no delata donde cambia el color. */
export const LINEA_CUADRICULA = '#808080';

/** Cuanto se oscurece el gris de la casilla para su numero. */
const TONO_NUMERO = 0.62;
const CONTRASTE_NUMERO = 3;
/**
 * Numeros de los demas colores mientras hay uno elegido: casi del tono de su casilla. Siguen
 * ahi si se miran de cerca, pero el que salta a la vista es el elegido.
 */
const TONO_APAGADO = 0.88;

function aHex(canales: number[]): string {
  return `#${canales.map((canal) => canal.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Numero de una casilla sin pintar: el gris de su fondo un par de tonos mas oscuro. Si el gris
 * es oscuro se oscurece algo mas, hasta leerse.
 */
export function colorNumero(gris: string): string {
  let factor = TONO_NUMERO;
  const color = () => aHex(canales(gris).map((canal) => Math.round(canal * factor)));
  while (contraste(gris, color()) < CONTRASTE_NUMERO && factor > 0) factor -= 0.02;
  return color();
}

/** Numero de los demas colores cuando hay uno elegido: se aclara hasta casi su fondo. */
export function colorNumeroApagado(gris: string): string {
  return aHex(canales(gris).map((canal) => Math.round(canal * TONO_APAGADO)));
}

/** Colores con que se dibuja cada numero del dibujo; el del 1 va en la posicion 0. */
export interface ColoresDeCasillas {
  /** Fondo de las casillas sin pintar. */
  sinPintar: string[];
  /** Cifra de las casillas sin pintar. */
  numeros: string[];
  /** Fondo de las casillas ya pintadas. */
  pintadas: string[];
}

/**
 * Los fondos no cambian nunca: cada casilla lleva su gris y, ya pintada, su color. Sin color
 * elegido el numero va un par de tonos mas oscuro que su gris. Con uno elegido, sus numeros
 * pasan a negro (y en negrita maxima, en el lienzo) y los de los demas se aclaran hasta casi
 * su fondo.
 */
export function coloresDeCasillas(
  paleta: readonly string[],
  elegido: number | null,
): ColoresDeCasillas {
  const grises = grisesDePaleta(paleta);
  const numeros =
    elegido === null
      ? grises.map(colorNumero)
      : grises.map((gris, i) => (i === elegido - 1 ? TINTA : colorNumeroApagado(gris)));
  return { sinPintar: grises, numeros, pintadas: [...paleta] };
}
