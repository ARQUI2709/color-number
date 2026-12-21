import '@fontsource/nunito/latin-800.css';
import './interfaz/estilos.css';
import { cargarDibujo } from './datos/catalogo';
import { mostrarError } from './interfaz/error';
import { mantenerVertical } from './interfaz/orientacion';
import { mostrarPintar } from './interfaz/pantallaPintar';

const contenedor = document.querySelector<HTMLElement>('#app');
if (!contenedor) throw new Error('Falta el elemento #app en index.html');
mantenerVertical(contenedor);

cargarDibujo('dino-verde').then(
  (dibujo) => mostrarPintar(contenedor, dibujo),
  (error: unknown) => {
    console.error(error);
    mostrarError(contenedor);
  },
);
