import type { Dibujo } from './dibujo';
import { trazoAlcanzaCasilla, type Punto } from './geometria';
import { caracterANumero } from './numeros';

export interface EstadoPintura {
  readonly dibujo: Dibujo;
  /** Numero de cada casilla, fila por fila; 0 = vacia. */
  readonly numeros: Uint8Array;
  /** 1 si la casilla ya esta pintada. */
  readonly pintadas: Uint8Array;
}

export type Resultado = 'pintada' | 'otroNumero' | 'ignorada';

/** Pincel generoso: distancia en pixeles desde el dedo hasta el borde de la casilla. */
export const RADIO_PINCEL_PX = 12;

/** Con `pintadas` continua donde iba; se copian para no compartir el progreso guardado. */
export function crearEstado(dibujo: Dibujo, pintadas?: Uint8Array): EstadoPintura {
  const numeros = Uint8Array.from([...dibujo.filas.join('')].map(caracterANumero));
  return {
    dibujo,
    numeros,
    pintadas:
      pintadas?.length === numeros.length ? pintadas.slice() : new Uint8Array(numeros.length),
  };
}

export function pintarCasilla(
  estado: EstadoPintura,
  x: number,
  y: number,
  numero: number,
): Resultado {
  const { ancho, alto } = estado.dibujo;
  if (x < 0 || y < 0 || x >= ancho || y >= alto) return 'ignorada';
  const indice = y * ancho + x;
  const propio = estado.numeros[indice];
  if (propio === 0 || estado.pintadas[indice] === 1) return 'ignorada';
  if (propio !== numero) return 'otroNumero';
  estado.pintadas[indice] = 1;
  return 'pintada';
}

/**
 * Pinta las casillas del numero que el trazo cruza o roza. Los puntos y el radio van en casillas.
 * Mide contra el segmento completo, asi un movimiento rapido no deja huecos.
 */
export function pintarTrazo(
  estado: EstadoPintura,
  desde: Punto,
  hasta: Punto,
  numero: number,
  radio: number,
): number[] {
  const { ancho, alto } = estado.dibujo;
  // Una casilla de mas a cada lado: el borde exacto del radio tambien cuenta.
  const x0 = Math.max(0, Math.floor(Math.min(desde.x, hasta.x) - radio) - 1);
  const x1 = Math.min(ancho - 1, Math.floor(Math.max(desde.x, hasta.x) + radio) + 1);
  const y0 = Math.max(0, Math.floor(Math.min(desde.y, hasta.y) - radio) - 1);
  const y1 = Math.min(alto - 1, Math.floor(Math.max(desde.y, hasta.y) + radio) + 1);
  const nuevas: number[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!trazoAlcanzaCasilla(desde, hasta, x, y, radio)) continue;
      if (pintarCasilla(estado, x, y, numero) === 'pintada') nuevas.push(y * ancho + x);
    }
  }
  return nuevas;
}

export function buscarPendientes(estado: EstadoPintura, numero: number): number[] {
  const indices: number[] = [];
  estado.numeros.forEach((propio, i) => {
    if (propio !== 0 && propio === numero && estado.pintadas[i] === 0) indices.push(i);
  });
  return indices;
}

/** Casillas pendientes por numero, de menor a mayor; los completos no aparecen. */
export function contarPendientes(estado: EstadoPintura): Map<number, number> {
  const cuenta = new Map<number, number>();
  for (let numero = 1; numero <= estado.dibujo.paleta.length; numero++) {
    const pendientes = buscarPendientes(estado, numero).length;
    if (pendientes > 0) cuenta.set(numero, pendientes);
  }
  return cuenta;
}

export function calcularAvance(estado: EstadoPintura, numero: number): number {
  const total = estado.numeros.reduce((suma, propio) => suma + (propio === numero ? 1 : 0), 0);
  return total === 0 ? 0 : 1 - buscarPendientes(estado, numero).length / total;
}

/** Parte del anillo que se dibuja: mientras falte algo, el hueco siempre se nota. */
export function llenadoAnillo(avance: number): number {
  return avance >= 1 ? 1 : Math.min(avance, 0.93);
}

export function estaCompleto(estado: EstadoPintura): boolean {
  return contarPendientes(estado).size === 0;
}

/** Color elegido tras tocar un boton: tocar otra vez el que ya esta elegido lo deja de elegir. */
export function alternarColor(elegido: number | null, tocado: number): number | null {
  return tocado === elegido ? null : tocado;
}
