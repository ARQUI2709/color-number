import { exportarRespaldo, importarRespaldo, leerRespaldo, type Respaldo } from '../datos/respaldo';
import { confirmar, crear, crearBoton, crearSeccion, Mensaje } from './piezas';

function resumir(conAvance: number, propios: number): string {
  const avances = `${conAvance} ${conAvance === 1 ? 'dibujo con avance' : 'dibujos con avance'}`;
  return `${avances} y ${propios} ${propios === 1 ? 'dibujo propio' : 'dibujos propios'}`;
}

/** Guardar y restaurar un respaldo. `pantalla` es la que se bloquea al confirmar. */
export function crearRespaldo(pantalla: HTMLElement, alRestaurar: () => void): HTMLElement {
  const mensaje = new Mensaje();

  async function exportar(): Promise<void> {
    mensaje.decir('Preparando el respaldo…', 'bien');
    try {
      // El formato sueco es AAAA-MM-DD, en hora local.
      const fecha = new Date().toLocaleDateString('sv-SE');
      const nombre = `color-number-${fecha}.json`;
      const archivo = new File([await exportarRespaldo()], nombre, { type: 'application/json' });
      const entregado = await entregar(archivo);
      mensaje.decir(entregado ? 'Respaldo listo. Guárdalo en un lugar seguro.' : '', 'bien');
    } catch (error) {
      console.warn(error);
      mensaje.decir('No se pudo crear el respaldo. Inténtalo otra vez.');
    }
  }

  async function restaurar(archivo: File): Promise<void> {
    mensaje.decir('Revisando el archivo…', 'bien');
    let respaldo: Respaldo;
    try {
      respaldo = await leerRespaldo(archivo);
    } catch (error) {
      console.warn(error);
      mensaje.decir(
        'Ese archivo está dañado o no es un respaldo de este juego. No se cambió nada.',
      );
      return;
    }
    const contenido = resumir(respaldo.progreso.length, respaldo.dibujosPropios.length);
    const si = await confirmar(pantalla, {
      titulo: '¿Restaurar este respaldo?',
      texto:
        `Trae ${contenido}. Se suma a lo que ya hay: de cada dibujo queda el avance más ` +
        'completo. El sonido y los colores quedarán como en el respaldo.',
      aceptar: 'Restaurar',
    });
    if (!si) {
      mensaje.decir('No se cambió nada.', 'bien');
      return;
    }
    try {
      const { dibujosConProgreso, dibujosPropios } = await importarRespaldo(respaldo);
      mensaje.decir(`Restaurado: ${resumir(dibujosConProgreso, dibujosPropios)}.`, 'bien');
      alRestaurar();
    } catch (error) {
      console.warn(error);
      mensaje.decir('No se pudo restaurar y no se cambió nada. Inténtalo otra vez.');
    }
  }

  const selector = crear('input');
  selector.type = 'file';
  selector.accept = '.json,application/json';
  selector.hidden = true;
  selector.addEventListener('change', () => {
    const archivo = selector.files?.[0];
    if (archivo) void restaurar(archivo);
    selector.value = '';
  });
  const acciones = crear('div', 'acciones');
  acciones.append(
    crearBoton('Guardar respaldo', 'secundario', () => void exportar()),
    crearBoton('Restaurar respaldo', 'secundario', () => selector.click()),
  );
  const explicacion =
    'Guarda una copia antes de cambiar de dispositivo o borrar la app. ' +
    'Incluye el avance y tus dibujos.';
  return crearSeccion(
    'Respaldo',
    crear('p', '', explicacion),
    acciones,
    selector,
    mensaje.elemento,
  );
}

/** Comparte el archivo o, si no se puede, lo descarga. false si el adulto lo cancelo. */
async function entregar(archivo: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return true;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false;
      console.warn(error);
    }
  }
  const enlace = crear('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = archivo.name;
  enlace.click();
  // Safari lee la direccion despues del clic.
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60_000);
  return true;
}
