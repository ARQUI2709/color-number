export const SEPARACION = 8;
const BOTON_MAXIMO = 88;
const BOTON_MINIMO = 48;

export interface DisenoPaleta {
  tamano: number;
  porFila: number;
  filas: number;
}

export function medirBotones(cantidad: number, tamano: number): number {
  return cantidad * (tamano + SEPARACION) - SEPARACION;
}

/**
 * Boton mas grande con el que caben todos sin deslizar. `largo` es el lado de la pantalla
 * donde va la paleta y `fondo`, lo que puede ocupar hacia el dibujo.
 */
export function disenarPaleta(total: number, largo: number, fondo: number): DisenoPaleta {
  for (let tamano = BOTON_MAXIMO; ; tamano -= 4) {
    const porFila = Math.max(1, Math.floor((largo + SEPARACION) / (tamano + SEPARACION)));
    const filas = Math.ceil(total / porFila);
    if (medirBotones(filas, tamano) <= fondo || tamano <= BOTON_MINIMO) {
      return { tamano, porFila: Math.min(porFila, total), filas };
    }
  }
}
