import type { PixelesRGBA } from '../logica/convertir';
import { reducirTamano } from '../logica/recorte';
import type { Tamano } from '../logica/vista';

const LADO_MAXIMO_PX = 1024;

/** Sin HEIC a proposito: asi iOS entrega las fotos ya convertidas a JPEG. */
export const FORMATOS_IMAGEN = 'image/png,image/jpeg,image/webp,image/gif,image/avif';

async function abrirConElemento(archivo: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    await imagen.decode();
    return imagen;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decodificar(archivo: Blob): Promise<CanvasImageSource & Tamano> {
  try {
    const mapa = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    return Object.assign(mapa, { ancho: mapa.width, alto: mapa.height });
  } catch {
    // Safari antiguo no admite las opciones; <img> tambien respeta la orientacion.
    const imagen = await abrirConElemento(archivo);
    return Object.assign(imagen, { ancho: imagen.naturalWidth, alto: imagen.naturalHeight });
  }
}

/** Abre la imagen derecha y reducida. Rechaza con un mensaje listo para el adulto. */
export async function leerImagen(archivo: Blob): Promise<PixelesRGBA> {
  try {
    const fuente = await decodificar(archivo);
    if (!fuente.ancho || !fuente.alto) throw new Error('Imagen sin medidas');
    const { ancho, alto } = reducirTamano(fuente, LADO_MAXIMO_PX);
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fuente, 0, 0, ancho, alto);
    if ('close' in fuente) fuente.close();
    return { ancho, alto, datos: ctx.getImageData(0, 0, ancho, alto).data };
  } catch (error) {
    console.warn(error);
    throw new Error(
      'No se pudo abrir esa imagen: está dañada o su formato no se admite (por ejemplo, HEIC). ' +
        'Prueba con una imagen JPG o PNG, o con una captura de pantalla.',
    );
  }
}

export function aCanvas({ ancho, alto, datos }: PixelesRGBA): HTMLCanvasElement {
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const imagen = lienzo.getContext('2d')!.createImageData(ancho, alto);
  imagen.data.set(datos);
  lienzo.getContext('2d')!.putImageData(imagen, 0, 0);
  return lienzo;
}
