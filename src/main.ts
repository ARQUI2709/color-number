import './interfaz/estilos.css';
import { mostrarInicio } from './interfaz/inicio';

const contenedor = document.querySelector<HTMLElement>('#app');
if (!contenedor) throw new Error('Falta el elemento #app en index.html');
mostrarInicio(contenedor);
