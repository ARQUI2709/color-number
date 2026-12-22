import { agruparColores, type Color } from './agrupar';
import { COLORES_POR_NIVEL, leerDibujo, type Dibujo, type Dificultad } from './dibujo';
import { buscarOpacos, quitarFondo } from './fondo';
import {
  ajustarATrama,
  buscarEje,
  buscarLimites,
  elegirCuadricula,
  type Caja,
  type Cuadricula,
} from './cuadricula';
import { igualarMitades, leerCasillas, pintarTrazos, rescatarDetalles } from './muestrear';
import { detectarTrama } from './pixelArt';
import { aFilas, buscarZonas, numerar, type Rejilla } from './rejilla';
import { convertirPorRegiones } from './regiones';
import {
  buscarDetallesFoto,
  DISTANCIA_MINIMA,
  fusionarColores,
  limpiarZonas,
  separarColores,
  suavizarMayoria,
} from './simplificar';
import { medirBorde, medirLisos, reducir, suavizarFoto } from './suavizar';
import { separarTrazos } from './trazos';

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
  /** Sin indicar, se quita salvo en fotos: ahi casi nunca es liso y la figura sale a pedazos. */
  quitarFondo?: boolean;
  /** En pixeles de la imagen; por defecto, completa. */
  recorte?: Recorte;
}

export interface Conversion {
  dibujo: Dibujo;
  /** Consejos para el adulto, en espanol y listos para mostrar. */
  avisos: string[];
  /** Si se intento quitar el fondo, pedido o decidido solo. */
  fondoQuitado: boolean;
}

export const LADOS_POR_NIVEL: Record<Dificultad, { minimo: number; maximo: number }> = {
  facil: { minimo: 8, maximo: 16 },
  medio: { minimo: 17, maximo: 24 },
  dificil: { minimo: 25, maximo: 64 },
};

/** Zonas de hasta este tamano se absorben en la vecina. */
const ZONA_DIMINUTA: Record<Dificultad, number> = { facil: 1, medio: 1, dificil: 2 };
/** En casillas: una linea mas delgada se omite entera, salvo que falten colores. */
const GROSOR_MINIMO: Record<Dificultad, number> = { facil: 1, medio: 0.3, dificil: 0.15 };
const CONTORNO_GRUESO = 0.6;
/** Algo mas que una casilla: un contorno que varia cerca del limite se leeria a pedazos. */
const GROSOR_MAXIMO = 1.2;
/** Un contorno no pasa de esta parte de la figura; algo mas grueso es una parte rellena. */
const GROSOR_CONTORNO = 0.036;
const LADO_IMAGEN = 1024;
/**
 * Fotos. La parte lisa se mide siempre a 256 pixeles para no depender del tamano. Con imagenes
 * de prueba (4 fotos de muestra y 5 dibujos generados por codigo, tambien en JPEG de calidad 60
 * y 85, al doble y a la mitad), los dibujos dan de 0.86 a 0.96, un mosaico de cuadros 0.99, y
 * las fotos de 0.29 a 0.71 (un cohete con mucho cielo es la mas lisa). Un dibujo con textura
 * (acuarela) puede pasar por foto; el pixel art se reconoce antes y nunca lo es.
 * Ademas, una imagen con el borde de un solo color o transparente (icono, recorte, foto de
 * estudio) no se trata como foto: su fondo se quita bien. En las fotos de prueba el color mas repetido del borde ocupa de
 * 0.19 a 0.46 de este; en dibujos e iconos con fondo, 1.
 */
const LADO_MEDIDA = 256;
const LISOS_FOTO = 0.8;
const BORDE_FOTO = 0.6;
/** Una foto se trabaja mas chica: el suavizado debe tardar menos de un segundo en un telefono. */
const LADO_FOTO = 256;
/** Suavizado de fotos: radio en pixeles a LADO_FOTO y diferencia RGB que aun cuenta. */
const RADIO_SUAVIZADO = 5;
const RANGO_SUAVIZADO = 22;
/** En fotos la textura deja muchas motas: se absorben zonas mas grandes en todos los niveles. */
const ZONA_DIMINUTA_FOTO = 2;
/** Una mota de foto se conserva (brillo de un ojo) solo si contrasta mucho con lo de alrededor. */
const CONTRASTE_FOTO = 55;
/**
 * Dificil se convierte por regiones (ver regiones.ts) a este tamano: unos 10 pixeles por
 * casilla con 64 casillas. Con el promedio de los pixeles, para que las zonas salgan limpias.
 */
const LADO_REGIONES = 640;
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

function contarColores({ numeros }: Rejilla): number {
  return new Set(numeros.filter(Boolean)).size;
}

function leerPixelArt(
  etiquetas: Uint8Array,
  anchoImagen: number,
  cuadricula: Cuadricula,
  colores: readonly Color[],
  dificultad: Dificultad,
): Rejilla {
  const { minimo, maximo } = COLORES_POR_NIVEL[dificultad];
  const leida = leerCasillas(etiquetas, anchoImagen, cuadricula, colores.length);
  fusionarColores(leida, colores, minimo, maximo);
  separarColores(leida, colores, DISTANCIA_MINIMA[dificultad], minimo);
  limpiarZonas(leida, colores, ZONA_DIMINUTA[dificultad], new Set(), true);
  return encuadrar(leida, LADOS_POR_NIVEL[dificultad].minimo);
}

/**
 * Si faltan colores para el nivel, se buscan los que la imagen si tiene y se habian dejado por
 * fuera. Nunca se inventan: si la imagen no da mas, el dibujo queda con menos.
 */
function leerIlustracion(
  etiquetas: Uint8Array,
  anchoImagen: number,
  limites: Caja,
  colores: readonly Color[],
  dificultad: Dificultad,
  foto: boolean,
): Rejilla {
  const { minimo, maximo } = COLORES_POR_NIVEL[dificultad];
  const lados = LADOS_POR_NIVEL[dificultad];
  const largo = Math.max(limites.x1 - limites.x0, limites.y1 - limites.y0);
  const casilla = largo / lados.maximo;
  const grosorMaximo = Math.min(casilla * GROSOR_MAXIMO, largo * GROSOR_CONTORNO);
  const trazos = separarTrazos(etiquetas, anchoImagen, grosorMaximo, casilla * 2, colores);
  const eje = buscarEje(etiquetas, anchoImagen, limites);
  const { relleno } = trazos;
  const grosorMayor = trazos.grosorMayor / casilla;
  // Un contorno grueso manda en la cuadricula; uno delgado se acomoda a ella.
  const guia = grosorMayor >= CONTORNO_GRUESO ? etiquetas : relleno;
  const elegir = (conContorno: boolean): (() => Cuadricula) => {
    let elegida: Cuadricula | null = null;
    return () =>
      (elegida ??= elegirCuadricula(
        conContorno ? guia : relleno,
        anchoImagen,
        limites,
        lados,
        colores,
        eje,
        conContorno,
      ));
  };
  const conLineas = elegir(true);
  const sinLineas = elegir(false);

  const dibujar = (
    soloImportantes: boolean,
    grosorMinimo: number,
    conContorno = grosorMayor >= grosorMinimo,
  ): Rejilla => {
    const cuadricula = (conContorno ? conLineas : sinLineas)();
    const leida = leerCasillas(relleno, anchoImagen, cuadricula, colores.length);
    const lineas = pintarTrazos(leida, trazos, anchoImagen, cuadricula, grosorMinimo);
    const protegidas = rescatarDetalles(
      etiquetas,
      anchoImagen,
      cuadricula,
      leida,
      colores,
      soloImportantes,
    );
    for (const casilla of lineas) protegidas.add(casilla);
    if (eje !== null) igualarMitades(leida, etiquetas, anchoImagen, cuadricula, protegidas, eje);
    fusionarColores(leida, colores, minimo, maximo);
    if (foto) {
      // En fotos casi todo parece detalle o trazo: protegerlo dejaria las motas de la textura.
      // Solo se protegen los colores escasos y bien distintos (ojos, nariz). Se limpia antes de
      // separar los colores: con solo dos o tres colores grandes alrededor, la mayoria se lleva
      // los detalles chicos aunque sean de otro color.
      const detalles = buscarDetallesFoto(leida, colores, DISTANCIA_MINIMA[dificultad]);
      suavizarMayoria(leida, colores, detalles);
      limpiarZonas(leida, colores, ZONA_DIMINUTA_FOTO, detalles, false, CONTRASTE_FOTO);
      separarColores(leida, colores, DISTANCIA_MINIMA[dificultad], minimo);
    } else {
      separarColores(leida, colores, DISTANCIA_MINIMA[dificultad], minimo);
      limpiarZonas(leida, colores, ZONA_DIMINUTA[dificultad], protegidas, false);
    }
    const dibujo = encuadrar(leida, lados.minimo);
    return Math.max(dibujo.ancho, dibujo.alto) > lados.maximo
      ? dibujar(soloImportantes, grosorMinimo, true)
      : dibujo;
  };
  const rejilla = dibujar(true, GROSOR_MINIMO[dificultad]);
  if (contarColores(rejilla) >= minimo) return rejilla;
  const conMas = dibujar(false, GROSOR_MINIMO[dificultad]);
  return contarColores(conMas) > contarColores(rejilla) ? conMas : rejilla;
}

/** Una foto casi no tiene partes de un solo color; un dibujo, casi todo. */
function esFoto(imagen: PixelesRGBA): boolean {
  const chica = reducir(imagen, LADO_MEDIDA, false);
  return medirLisos(chica, buscarOpacos(chica)) < LISOS_FOTO && medirBorde(chica) < BORDE_FOTO;
}

/** Lanza un error con mensaje claro para el adulto si no sale un dibujo valido. */
export function convertirImagen(pixeles: PixelesRGBA, opciones: OpcionesConversion): Conversion {
  const { dificultad } = opciones;
  const lados = LADOS_POR_NIVEL[dificultad];
  const avisos: string[] = [];

  let imagen = preparar(pixeles, opciones.recorte);
  let figura = buscarOpacos(imagen);
  if (!figura.includes(1)) {
    throw new Error('La imagen es transparente por completo. Prueba con otra.');
  }
  // Antes de quitar el fondo, que no cambia la imagen: el pixel art nunca es foto.
  const trama = detectarTrama(imagen);
  const foto = !trama && esFoto(imagen);
  const porRegiones = dificultad === 'dificil' && !trama;
  if (porRegiones) {
    imagen = reducir(imagen, LADO_REGIONES, true);
    figura = buscarOpacos(imagen);
  } else if (foto) {
    imagen = suavizarFoto(reducir(imagen, LADO_FOTO, true), RADIO_SUAVIZADO, RANGO_SUAVIZADO);
    figura = buscarOpacos(imagen);
  }
  const fondoQuitado = opciones.quitarFondo ?? !foto;
  if (fondoQuitado && !quitarFondo(imagen, figura)) {
    avisos.push(
      'El fondo no es liso y no se pudo quitar. Recorta más cerca de la figura o usa una imagen con fondo blanco.',
    );
  }
  if (foto && opciones.quitarFondo === undefined) {
    avisos.push(
      'Parece una foto: se conservó el fondo. Recorta cerca de la figura o marca «Quitar el fondo».',
    );
  }
  const limites = buscarLimites(figura, imagen.ancho, imagen.alto);
  if (!limites) {
    throw new Error(
      'No se encontró una figura: toda la imagen parece fondo. Prueba sin quitar el fondo o con otra imagen.',
    );
  }

  let colores: Color[];
  let rejilla: Rejilla;
  if (porRegiones) {
    const { maximo } = COLORES_POR_NIVEL[dificultad];
    const regiones = convertirPorRegiones(
      imagen,
      figura,
      lados.maximo,
      maximo,
      DISTANCIA_MINIMA[dificultad],
    );
    colores = regiones.colores;
    rejilla = encuadrar(regiones.rejilla, lados.minimo);
  } else {
    const agrupados = agruparColores(imagen, figura, !trama || trama.paso >= 4);
    const { etiquetas } = agrupados;
    colores = agrupados.colores;
    const exacta = trama && ajustarATrama(limites, trama, lados);
    rejilla = exacta
      ? leerPixelArt(etiquetas, imagen.ancho, exacta, colores, dificultad)
      : leerIlustracion(etiquetas, imagen.ancho, limites, colores, dificultad, foto);
  }
  if (contarColores(rejilla) === 0) {
    throw new Error(
      'No quedó nada para pintar. Recorta más cerca de la figura o prueba sin quitar el fondo.',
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

  const final = numerar(rejilla, colores);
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
  return { dibujo, avisos, fondoQuitado };
}
