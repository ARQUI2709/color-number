import type { PixelesRGBA } from './convertir';

/** Tamano de cada punto del pixel art y posicion de sus lineas, en pixeles de la imagen. */
export interface Trama {
  paso: number;
  faseX: number;
  faseY: number;
}

const CAMBIO_MINIMO = 60;
const REGULARIDAD_MINIMA = 0.75;
const PUNTOS_MINIMOS = 8;
/** Un dibujo asi de pequeno y sin puntos ampliados ya es pixel art a tamano real. */
const LADO_ORIGINAL = 64;

/** Cuantos cambios bruscos de color hay en cada columna y en cada fila. */
function contarCambios({ ancho, alto, datos }: PixelesRGBA): [Float32Array, Float32Array] {
  const columnas = new Float32Array(ancho);
  const filas = new Float32Array(alto);
  const cambia = (a: number, b: number): boolean => {
    const transparenteA = datos[a + 3]! < 128;
    const transparenteB = datos[b + 3]! < 128;
    if (transparenteA || transparenteB) return transparenteA !== transparenteB;
    return (
      Math.abs(datos[a]! - datos[b]!) +
        Math.abs(datos[a + 1]! - datos[b + 1]!) +
        Math.abs(datos[a + 2]! - datos[b + 2]!) >
      CAMBIO_MINIMO
    );
  };
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      if (x > 0 && cambia(i, i - 4)) columnas[x]!++;
      if (y > 0 && cambia(i, i - ancho * 4)) filas[y]!++;
    }
  }
  return [columnas, filas];
}

/** Regularidad de 0 a 1 con que los cambios caen cada `paso` pixeles, y donde caen. */
function medirRitmo(cambios: Float32Array, paso: number): { regularidad: number; fase: number } {
  let seno = 0;
  let coseno = 0;
  let total = 0;
  for (let i = 0; i < cambios.length; i++) {
    const peso = cambios[i]!;
    if (peso === 0) continue;
    const angulo = (2 * Math.PI * i) / paso;
    seno += peso * Math.sin(angulo);
    coseno += peso * Math.cos(angulo);
    total += peso;
  }
  return {
    regularidad: total === 0 ? 0 : Math.hypot(seno, coseno) / total,
    fase: (Math.atan2(seno, coseno) / (2 * Math.PI)) * paso,
  };
}

/** Reconoce el pixel art, aunque este ampliado, con lineas o con un paso no entero. */
export function detectarTrama(imagen: PixelesRGBA): Trama | null {
  const lado = Math.max(imagen.ancho, imagen.alto);
  const [columnas, filas] = contarCambios(imagen);
  const pasos: number[] = [];
  for (let paso = 2; paso <= lado / PUNTOS_MINIMOS; paso += (paso * paso) / (4 * lado)) {
    pasos.push(paso);
  }
  const regular = pasos.map((paso) => {
    const enColumnas = medirRitmo(columnas, paso).regularidad;
    if (enColumnas < REGULARIDAD_MINIMA) return 0;
    return Math.min(enColumnas, medirRitmo(filas, paso).regularidad);
  });
  const mejor = Math.max(0, ...regular);
  if (mejor < REGULARIDAD_MINIMA) {
    return lado <= LADO_ORIGINAL ? { paso: 1, faseX: 0, faseY: 0 } : null;
  }
  // La mitad o un tercio del paso real tambien parecen regulares: vale el mayor.
  let i = regular.length - 1;
  while (regular[i]! < mejor * 0.9) i--;
  while (i > 0 && regular[i - 1]! > regular[i]!) i--;
  const paso = pasos[i]!;
  return { paso, faseX: medirRitmo(columnas, paso).fase, faseY: medirRitmo(filas, paso).fase };
}
