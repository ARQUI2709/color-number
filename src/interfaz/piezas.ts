import './adultos.css';
import { ICONO_VOLVER } from './iconosAdultos';

export function crear<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  clase = '',
  texto = '',
): HTMLElementTagNameMap[K] {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto) elemento.textContent = texto;
  return elemento;
}

export function crearBoton(
  texto: string,
  clase: string,
  alTocar: () => unknown,
): HTMLButtonElement {
  const boton = crear('button', `boton ${clase}`, texto);
  boton.type = 'button';
  boton.addEventListener('click', alTocar);
  return boton;
}

export function crearSeccion(titulo: string, ...contenido: HTMLElement[]): HTMLElement {
  const seccion = crear('section', 'seccion');
  seccion.append(crear('h2', '', titulo), ...contenido);
  return seccion;
}

/** Texto que los lectores de pantalla anuncian al cambiar. Vacio no ocupa lugar. */
export class Mensaje {
  readonly elemento = crear('p', 'mensaje');

  constructor() {
    this.elemento.setAttribute('role', 'status');
  }

  decir(texto: string, tipo: 'bien' | 'aviso' = 'aviso'): void {
    this.elemento.textContent = texto;
    this.elemento.dataset['tipo'] = tipo;
  }
}

export interface Pagina {
  pantalla: HTMLElement;
  cuerpo: HTMLElement;
}

/** Pagina de la zona de adultos: titulo, boton de volver y contenido que se desplaza. */
export function mostrarPagina(
  contenedor: HTMLElement,
  titulo: string,
  alVolver: () => void,
): Pagina {
  const pantalla = crear('div', 'adultos');
  const cuerpo = crear('div', 'pagina');
  const cabecera = crear('header', 'cabecera');
  const volver = crearBoton('', 'volver', alVolver);
  volver.setAttribute('aria-label', 'Volver');
  volver.innerHTML = ICONO_VOLVER;
  const encabezado = crear('h1', '', titulo);
  encabezado.tabIndex = -1;
  cabecera.append(volver, encabezado);
  cuerpo.append(cabecera);
  pantalla.append(cuerpo);
  contenedor.replaceChildren(pantalla);
  encabezado.focus({ preventScroll: true });
  return { pantalla, cuerpo };
}

export interface Pregunta {
  titulo: string;
  texto: string;
  aceptar: string;
  peligro?: boolean;
}

/**
 * Confirmacion dentro de la pagina. No usa <dialog> modal: esa capa queda fuera de #app
 * y no se giraria con el dispositivo acostado.
 */
export function confirmar(pantalla: HTMLElement, pregunta: Pregunta): Promise<boolean> {
  return new Promise((resolver) => {
    const anterior = document.activeElement as HTMLElement | null;
    const fondo = crear('div', 'fondo-dialogo');
    const dialogo = crear('div', 'dialogo');
    dialogo.setAttribute('role', 'alertdialog');
    dialogo.setAttribute('aria-modal', 'true');
    dialogo.setAttribute('aria-labelledby', 'dialogo-titulo');
    dialogo.setAttribute('aria-describedby', 'dialogo-texto');
    const titulo = crear('h2', '', pregunta.titulo);
    titulo.id = 'dialogo-titulo';
    const texto = crear('p', '', pregunta.texto);
    texto.id = 'dialogo-texto';

    const cerrar = (respuesta: boolean): void => {
      fondo.remove();
      pantalla.inert = false;
      anterior?.focus({ preventScroll: true });
      resolver(respuesta);
    };
    const cancelar = crearBoton('Cancelar', 'secundario', () => cerrar(false));
    const aceptar = crearBoton(pregunta.aceptar, pregunta.peligro ? 'peligro' : '', () =>
      cerrar(true),
    );
    const acciones = crear('div', 'acciones');
    acciones.append(cancelar, aceptar);
    dialogo.append(titulo, texto, acciones);
    fondo.append(dialogo);
    fondo.addEventListener('keydown', (evento) => {
      if (evento.key === 'Escape') cerrar(false);
    });
    pantalla.inert = true;
    pantalla.after(fondo);
    cancelar.focus();
  });
}
