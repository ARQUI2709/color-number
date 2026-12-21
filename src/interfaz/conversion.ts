import type { Conversion, OpcionesConversion, PixelesRGBA } from '../logica/convertir';

type Respuesta = { conversion: Conversion } | { error: string };

/** Convierte en segundo plano y devuelve como cancelar: un pedido nuevo descarta el anterior. */
export function convertirEnFondo(
  pixeles: PixelesRGBA,
  opciones: OpcionesConversion,
  alTerminar: (conversion: Conversion) => void,
  alFallar: (mensaje: string) => void,
): () => void {
  const trabajador = new Worker(new URL('./convertidor.worker.ts', import.meta.url), {
    type: 'module',
  });
  trabajador.addEventListener('message', ({ data }: MessageEvent<Respuesta>) => {
    trabajador.terminate();
    if ('conversion' in data) alTerminar(data.conversion);
    else alFallar(data.error);
  });
  trabajador.addEventListener('error', () => {
    trabajador.terminate();
    alFallar('No se pudo convertir la imagen. Inténtalo otra vez.');
  });
  trabajador.postMessage([pixeles, opciones]);
  return () => trabajador.terminate();
}
