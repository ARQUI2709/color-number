import { ICONO_REPETIR } from './iconos';

export function mostrarError(contenedor: HTMLElement): void {
  const aviso = document.createElement('div');
  aviso.className = 'aviso';
  const texto = document.createElement('p');
  texto.textContent = 'No se pudo cargar el dibujo. Revisa la conexión e inténtalo otra vez.';
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'control';
  boton.setAttribute('aria-label', 'Reintentar');
  boton.innerHTML = ICONO_REPETIR;
  boton.addEventListener('click', () => location.reload());
  aviso.append(texto, boton);
  contenedor.replaceChildren(aviso);
}
