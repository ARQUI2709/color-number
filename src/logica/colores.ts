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
/** Cuanto se acercan al blanco las casillas sin pintar de los demas colores con uno elegido. */
const APAGADO = 0.7;
/**
 * Las ya pintadas de los demas colores se apagan mucho menos: el nino sigue viendo lo que
 * lleva hecho, pero no compite con lo que le falta del color elegido.
 */
const APAGADO_PINTADA = 0.3;
/** Diferencia minima entre una casilla del color elegido y la apagada mas oscura. */
const CONTRASTE_FOCO = 1.3;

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

/** Acerca un color al blanco: lo que no es del color elegido se queda atras. */
export function apagar(hex: string, cuanto = APAGADO): string {
  return aHex(canales(hex).map((canal) => Math.round(canal + (255 - canal) * cuanto)));
}

/** La casilla sin pintar mas oscura posible una vez apagada. */
const APAGADA_MAS_OSCURA = apagar(aHex([GRIS_OSCURO, GRIS_OSCURO, GRIS_OSCURO]));

/**
 * Fondo de las casillas sin pintar del color elegido: su gris, oscurecido lo justo para
 * destacar entre todas las apagadas aunque sea el gris mas claro del dibujo.
 */
export function fondoEnFoco(gris: string): string {
  let factor = 1;
  const color = () => aHex(canales(gris).map((canal) => Math.round(canal * factor)));
  while (contraste(APAGADA_MAS_OSCURA, color()) < CONTRASTE_FOCO && factor > 0) factor -= 0.02;
  return color();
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
 * Sin color elegido cada casilla lleva su gris y su numero un par de tonos mas oscuro. Con uno
 * elegido, las suyas sin pintar destacan (gris algo mas oscuro y numero negro) y todo lo demas
 * se apaga hacia el blanco: mucho lo que falta pintar y poco lo ya pintado.
 */
export function coloresDeCasillas(
  paleta: readonly string[],
  elegido: number | null,
): ColoresDeCasillas {
  const grises = grisesDePaleta(paleta);
  const normales = grises.map(colorNumero);
  if (elegido === null) return { sinPintar: grises, numeros: normales, pintadas: [...paleta] };
  const enFoco = (i: number) => i === elegido - 1;
  return {
    sinPintar: grises.map((gris, i) => (enFoco(i) ? fondoEnFoco(gris) : apagar(gris))),
    numeros: normales.map((numero, i) => (enFoco(i) ? TINTA : apagar(numero))),
    pintadas: paleta.map((color, i) => (enFoco(i) ? color : apagar(color, APAGADO_PINTADA))),
  };
}
