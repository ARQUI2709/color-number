import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './interfaz/estilos.css';
import { leerAjustes } from './datos/ajustes';
import { listarIncluidos } from './datos/catalogo';
import { listarPropios } from './datos/dibujosPropios';
import { guardarProgreso, leerProgreso, leerTodoProgreso } from './datos/progreso';
import { mostrarAdultos } from './interfaz/adultos';
import { mostrarError } from './interfaz/error';
import { mostrarGaleria } from './interfaz/galeria';
import { mantenerVertical } from './interfaz/orientacion';
import { mostrarPintar } from './interfaz/pantallaPintar';
import { activarSonido } from './interfaz/sonido';
import { aplicarTema } from './interfaz/tema';
import type { Dibujo } from './logica/dibujo';
import { aplicarActualizacion, registrarPwa } from './pwa';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Falta el elemento #app en index.html');
const contenedor = app;

/** Ultimo guardado en curso: la galeria lo espera para mostrar el avance al dia. */
let guardado = Promise.resolve();

async function abrirGaleria(): Promise<void> {
  await guardado;
  const [incluidos, propios, progresos] = await Promise.all([
    listarIncluidos(),
    listarPropios(),
    leerTodoProgreso(),
  ]);
  mostrarGaleria(contenedor, {
    dibujos: [...propios, ...incluidos],
    progresos,
    alElegir: (dibujo) => void abrirDibujo(dibujo).catch(fallar),
    alAbrirAdultos: () => mostrarAdultos(contenedor, { alSalir: volver }),
  });
}

async function abrirDibujo(dibujo: Dibujo): Promise<void> {
  const progreso = await leerProgreso(dibujo);
  mostrarPintar(contenedor, dibujo, {
    pintadas: progreso?.pintadas,
    alGuardar: (estado) => {
      guardado = guardarProgreso(estado);
    },
    alSalir: volver,
  });
}

function volver(): void {
  abrirGaleria().then(aplicarActualizacion, fallar);
}

function fallar(error: unknown): void {
  console.error(error);
  mostrarError(contenedor);
}

mantenerVertical(contenedor);
registrarPwa();
leerAjustes()
  .then(({ sonido, tema }) => {
    activarSonido(sonido);
    aplicarTema(tema);
    return abrirGaleria();
  })
  .catch(fallar);
