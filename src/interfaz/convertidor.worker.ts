import { convertirImagen, type OpcionesConversion, type PixelesRGBA } from '../logica/convertir';

addEventListener('message', (evento: MessageEvent<[PixelesRGBA, OpcionesConversion]>) => {
  try {
    postMessage({ conversion: convertirImagen(...evento.data) });
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
});
