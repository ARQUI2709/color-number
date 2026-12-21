import type { Recorte } from './convertir';
import type { Tamano } from './vista';

export type Agarre = 'mover' | 'no' | 'ne' | 'so' | 'se';

const limitar = (valor: number, minimo: number, maximo: number): number =>
  Math.min(maximo, Math.max(minimo, valor));

/** Medidas para que el lado mayor no pase del maximo; nunca amplia. */
export function reducirTamano({ ancho, alto }: Tamano, maximo: number): Tamano {
  const factor = Math.min(1, maximo / Math.max(ancho, alto));
  return {
    ancho: Math.max(1, Math.round(ancho * factor)),
    alto: Math.max(1, Math.round(alto * factor)),
  };
}

/**
 * Recorte despues de arrastrar una esquina o el centro. Todo en pixeles de la imagen:
 * nunca sale de ella ni baja del minimo por lado.
 */
export function arrastrarRecorte(
  inicial: Recorte,
  agarre: Agarre,
  dx: number,
  dy: number,
  imagen: Tamano,
  minimo: number,
): Recorte {
  if (agarre === 'mover') {
    return {
      ...inicial,
      x: Math.round(limitar(inicial.x + dx, 0, imagen.ancho - inicial.ancho)),
      y: Math.round(limitar(inicial.y + dy, 0, imagen.alto - inicial.alto)),
    };
  }
  const minimoX = Math.min(minimo, inicial.ancho);
  const minimoY = Math.min(minimo, inicial.alto);
  let izquierda = inicial.x;
  let arriba = inicial.y;
  let derecha = inicial.x + inicial.ancho;
  let abajo = inicial.y + inicial.alto;
  if (agarre === 'no' || agarre === 'so') {
    izquierda = Math.round(limitar(izquierda + dx, 0, derecha - minimoX));
  } else {
    derecha = Math.round(limitar(derecha + dx, izquierda + minimoX, imagen.ancho));
  }
  if (agarre === 'no' || agarre === 'ne') {
    arriba = Math.round(limitar(arriba + dy, 0, abajo - minimoY));
  } else {
    abajo = Math.round(limitar(abajo + dy, arriba + minimoY, imagen.alto));
  }
  return { x: izquierda, y: arriba, ancho: derecha - izquierda, alto: abajo - arriba };
}
