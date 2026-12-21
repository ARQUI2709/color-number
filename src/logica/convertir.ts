import { agruparColores } from './agrupar';
import { COLORES_POR_NIVEL, leerDibujo, type Dibujo, type Dificultad } from './dibujo';
import { buscarOpacos, quitarFondo } from './fondo';
import { buscarLimites, leerCasillas, rescatarDetalles, ubicarCuadricula } from './muestrear';
import { detectarTrama } from './pixelArt';
import { aFilas, buscarZonas, contarCasillas, numerar, type Rejilla } from './rejilla';
import { fusionarColores, limpiarZonas, separarTonos } from './simplificar';

export interface PixelesRGBA {
  ancho: number;
  alto: number;
  datos: Uint8ClampedArray;
}

export interface Recorte {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface OpcionesConversion {
  id: string;
  titulo: string;
  tema: string;
  dificultad: Dificultad;
  credito: Dibujo['credito'];
  /** Por defecto true. */
  quitarFondo?: boolean;
  /** En pixeles de la imagen; por defecto, completa. */
  recorte?: Recorte;
}

export interface Conversion {
  dibujo: Dibujo;
  /** Consejos para el adulto, en espanol y listos para mostrar. */
  avisos: string[];
}

export const LADOS_POR_NIVEL: Record<
  Dificultad,
  { minimo: number; maximo: number; ideal: number }
> = {
  facil: { minimo: 8, maximo: 16, ideal: 16 },
  medio: { minimo: 17, maximo: 24, ideal: 24 },
  dificil: { minimo: 25, maximo: 48, ideal: 40 },
};

/** Zonas de hasta este tamano se absorben en la vecina. */
const ZONA_DIMINUTA: Record<Dificultad, number> = { facil: 1, medio: 1, dificil: 2 };
const NOMBRE_NIVEL: Record<Dificultad, string> = {
  facil: 'fácil',
  medio: 'medio',
  dificil: 'difícil',
};
const LADO_IMAGEN = 1024;
const RELLENO_MINIMO = 0.2;
const ZONAS_POR_CASILLA = 0.25;

/** Recorta y reduce sin mezclar colores, para no crear tonos nuevos en los bordes. */
function preparar({ ancho, alto, datos }: PixelesRGBA, recorte?: Recorte): PixelesRGBA {
  const enteros = Number.isInteger(ancho) && Number.isInteger(alto) && ancho > 0 && alto > 0;
  if (!enteros || datos.length !== ancho * alto * 4) {
    throw new Error('No se pudo leer la imagen: está dañada o vacía. Prueba con otra.');
  }
  const pedido = recorte ?? { x: 0, y: 0, ancho, alto };
  const x0 = Math.max(0, Math.round(pedido.x));
  const y0 = Math.max(0, Math.round(pedido.y));
  const w = Math.min(ancho, Math.round(pedido.x + pedido.ancho)) - x0;
  const h = Math.min(alto, Math.round(pedido.y + pedido.alto)) - y0;
  if (!(w > 0 && h > 0)) throw new Error('El recorte quedó vacío. Elige una parte de la imagen.');
  const factor = Math.max(1, Math.max(w, h) / LADO_IMAGEN);
  const nuevoAncho = Math.max(1, Math.round(w / factor));
  const nuevoAlto = Math.max(1, Math.round(h / factor));
  const destino = new Uint8ClampedArray(nuevoAncho * nuevoAlto * 4);
  for (let y = 0; y < nuevoAlto; y++) {
    const fila = (y0 + Math.floor(((y + 0.5) * h) / nuevoAlto)) * ancho + x0;
    for (let x = 0; x < nuevoAncho; x++) {
      const desde = (fila + Math.floor(((x + 0.5) * w) / nuevoAncho)) * 4;
      const hacia = (y * nuevoAncho + x) * 4;
      for (let canal = 0; canal < 4; canal++) destino[hacia + canal] = datos[desde + canal]!;
    }
  }
  return { ancho: nuevoAncho, alto: nuevoAlto, datos: destino };
}

/** Quita filas y columnas vacias de los lados y centra si no llega al lado minimo. */
function encuadrar(rejilla: Rejilla, ladoMinimo: number): Rejilla {
  const caja = buscarLimites(rejilla.numeros, rejilla.ancho, rejilla.alto);
  if (!caja) return { ancho: 0, alto: 0, numeros: new Uint8Array() };
  const w = caja.x1 - caja.x0;
  const h = caja.y1 - caja.y0;
  const falta = Math.max(0, ladoMinimo - Math.max(w, h));
  const [margenX, margenY] = w >= h ? [falta, 0] : [0, falta];
  const ancho = w + margenX;
  const alto = h + margenY;
  const numeros = new Uint8Array(ancho * alto);
  for (let y = 0; y < h; y++) {
    const desde = (caja.y0 + y) * rejilla.ancho + caja.x0;
    const hacia = (y + Math.floor(margenY / 2)) * ancho + Math.floor(margenX / 2);
    numeros.set(rejilla.numeros.subarray(desde, desde + w), hacia);
  }
  return { ancho, alto, numeros };
}

/** Lanza un error con mensaje claro para el adulto si no sale un dibujo valido. */
export function convertirImagen(pixeles: PixelesRGBA, opciones: OpcionesConversion): Conversion {
  const { dificultad } = opciones;
  const { minimo, maximo } = COLORES_POR_NIVEL[dificultad];
  const lados = LADOS_POR_NIVEL[dificultad];
  const avisos: string[] = [];

  const imagen = preparar(pixeles, opciones.recorte);
  const figura = buscarOpacos(imagen);
  if (!figura.includes(1)) {
    throw new Error('La imagen es transparente por completo. Prueba con otra.');
  }
  if (opciones.quitarFondo !== false && !quitarFondo(imagen, figura)) {
    avisos.push(
      'El fondo no es liso y no se pudo quitar. Recorta más cerca de la figura o usa una imagen con fondo blanco.',
    );
  }
  const limites = buscarLimites(figura, imagen.ancho, imagen.alto);
  if (!limites) {
    throw new Error(
      'No se encontró una figura: toda la imagen parece fondo. Prueba sin quitar el fondo o con otra imagen.',
    );
  }

  const trama = detectarTrama(imagen);
  const { colores, etiquetas } = agruparColores(imagen, figura, !trama || trama.paso >= 4);
  const cuadricula = ubicarCuadricula(limites, trama, lados);
  const leida = leerCasillas(etiquetas, imagen.ancho, cuadricula, colores.length);
  const protegidas = cuadricula.exacta
    ? new Set<number>()
    : rescatarDetalles(etiquetas, imagen.ancho, cuadricula, leida, colores);
  fusionarColores(leida, colores, minimo, maximo);
  limpiarZonas(leida, colores, ZONA_DIMINUTA[dificultad], protegidas, cuadricula.exacta);

  const rejilla = encuadrar(leida, lados.minimo);
  const usados = contarCasillas(rejilla.numeros, colores.length).slice(1).filter(Boolean).length;
  const paleta = separarTonos(rejilla, colores, minimo);
  if (!paleta) {
    throw new Error(
      `No hay suficientes colores: el nivel ${NOMBRE_NIVEL[dificultad]} necesita al menos ${minimo}. ` +
        (dificultad === 'facil'
          ? 'Prueba con otra imagen o recorta más cerca de la figura.'
          : 'Prueba un nivel más fácil u otra imagen con más colores.'),
    );
  }
  if (usados === 1) {
    avisos.push(
      'La figura tiene un solo color; se le agregaron luces y sombras. Si no te gusta, prueba otro recorte u otra imagen.',
    );
  }
  const casillas = rejilla.numeros.reduce((suma, numero) => suma + (numero ? 1 : 0), 0);
  if (casillas < rejilla.numeros.length * RELLENO_MINIMO) {
    avisos.push('El dibujo quedó casi vacío. Recorta más cerca de la figura o usa otra imagen.');
  }
  if (buscarZonas(rejilla).length > casillas * ZONAS_POR_CASILLA) {
    avisos.push(
      'El dibujo quedó con demasiadas zonas pequeñas. ' +
        (dificultad === 'dificil'
          ? 'Recorta una sola figura o usa una imagen con colores lisos.'
          : 'Prueba un tamaño más grande, recorta una sola figura o usa colores lisos.'),
    );
  }

  const final = numerar(rejilla, paleta);
  const dibujo = leerDibujo({
    id: opciones.id,
    version: 1,
    titulo: opciones.titulo,
    tema: opciones.tema,
    dificultad,
    ancho: rejilla.ancho,
    alto: rejilla.alto,
    paleta: final.paleta.map((color) => color.hex),
    filas: aFilas(final.rejilla),
    credito: opciones.credito,
  });
  return { dibujo, avisos };
}
