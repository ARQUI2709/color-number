import type { Dibujo } from '../logica/dibujo';
import { recortarSegmento, type Punto } from '../logica/geometria';
import { Gestos, type Accion } from '../logica/gestos';
import { buscarObjetivo, DURACION_AYUDA_MS, ESPERA_GUIA_MS } from '../logica/guia';
import {
  alternarColor,
  buscarPendientes,
  crearEstado,
  estaCompleto,
  pintarTrazo,
  RADIO_PINCEL_PX,
  type EstadoPintura,
} from '../logica/pintar';
import { ubicarEnCaja } from '../logica/orientacion';
import { aCasillas, aplicarPellizco } from '../logica/vista';
import { Botones } from './botones';
import { celebrar } from './celebracion';
import { ICONO_AYUDA, ICONO_REPETIR, ICONO_VOLVER } from './iconos';
import { FUENTE, Lienzo } from './lienzo';
import { giroActual } from './orientacion';
import { sonarCelebracion, sonarNumeroCompleto, sonarPintada } from './sonido';

/** Parte de la pantalla que puede ocupar la paleta. */
const FONDO_PALETA = 0.35;

function crearControl(etiqueta: string, icono: string, alTocar: () => void): HTMLButtonElement {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'control';
  boton.setAttribute('aria-label', etiqueta);
  boton.innerHTML = icono;
  boton.addEventListener('click', alTocar);
  return boton;
}

export interface OpcionesPintar {
  /** Casillas ya pintadas, si se continua un dibujo. */
  pintadas?: Uint8Array;
  alGuardar: (estado: EstadoPintura) => void;
  alSalir: () => void;
}

export function mostrarPintar(
  contenedor: HTMLElement,
  dibujo: Dibujo,
  opciones: OpcionesPintar,
): void {
  const estado = crearEstado(dibujo, opciones.pintadas);
  const gestos = new Gestos();
  const lienzo = new Lienzo(estado);
  const botones = new Botones(estado);
  let elegido: number | null = null;
  /**
   * Dedo que toco el color ya elegido: al levantarlo se deja de elegir. Si antes llega al dibujo
   * es que arrastraba desde el boton para pintar, y el color sigue elegido.
   */
  let soltarCon: number | null = null;
  let esperaGuia = 0;
  let finAyuda = 0;
  let sinGuardar = false;
  let cerrada = false;
  let terminado = estaCompleto(estado);

  const pantalla = document.createElement('div');
  pantalla.className = 'pantalla';
  const barra = document.createElement('div');
  barra.className = 'barra';
  const ayuda = crearControl('Ayuda', ICONO_AYUDA, ayudar);
  barra.append(crearControl('Volver', ICONO_VOLVER, salir), ayuda);
  pantalla.append(barra, lienzo.elemento, botones.elemento);

  function brillar(): void {
    const objetivo = buscarObjetivo(estado, elegido);
    lienzo.resaltar(objetivo?.tipo === 'casillas' ? objetivo.indices : []);
    botones.brillar(objetivo?.tipo === 'boton' ? objetivo.numero : null);
  }

  function guardar(): void {
    if (!sinGuardar) return;
    sinGuardar = false;
    opciones.alGuardar(estado);
  }

  function guardarAlOcultar(): void {
    if (document.visibilityState === 'hidden') guardar();
  }

  function cerrar(): void {
    cerrada = true;
    guardar();
    clearTimeout(esperaGuia);
    clearTimeout(finAyuda);
    document.removeEventListener('visibilitychange', guardarAlOcultar);
    observador.disconnect();
    lienzo.detener();
  }

  function salir(): void {
    if (cerrada) return;
    cerrar();
    opciones.alSalir();
  }

  /** Apaga el brillo y vuelve a contar la inactividad desde cero. */
  function reiniciarGuia(): void {
    clearTimeout(esperaGuia);
    clearTimeout(finAyuda);
    lienzo.resaltar([]);
    botones.brillar(null);
    if (!estaCompleto(estado)) esperaGuia = window.setTimeout(brillar, ESPERA_GUIA_MS);
  }

  function ayudar(): void {
    reiniciarGuia();
    brillar();
    finAyuda = window.setTimeout(reiniciarGuia, DURACION_AYUDA_MS);
  }

  function elegir(numero: number | null): void {
    elegido = numero;
    botones.elegir(numero);
    lienzo.elegir(numero);
    reiniciarGuia();
  }

  function trazar(desde: Punto, hasta: Punto): void {
    if (elegido === null || terminado) return;
    // Al ampliar, el dibujo sigue por debajo de los botones: ahi no se pinta.
    const visible = recortarSegmento(desde, hasta, 0, 0, lienzo.area.ancho, lienzo.area.alto);
    if (!visible) return;
    soltarCon = null;
    const [a, b] = visible.map((punto) => aCasillas(punto, lienzo.vista)) as [Punto, Punto];
    const nuevas = pintarTrazo(estado, a, b, elegido, RADIO_PINCEL_PX / lienzo.vista.escala);
    if (nuevas.length === 0) return;

    sinGuardar = true;
    sonarPintada();
    lienzo.actualizar(nuevas);
    botones.actualizar(elegido);
    if (buscarPendientes(estado, elegido).length === 0) {
      botones.completar(elegido);
      // Al terminar el dibujo suena la celebracion, no las dos a la vez.
      if (!estaCompleto(estado)) sonarNumeroCompleto();
      elegido = null;
      lienzo.elegir(null);
    }
    reiniciarGuia();
  }

  /** Un dibujo ya completo se puede mirar o empezar de nuevo. */
  function ofrecerRepetir(): void {
    ayuda.disabled = true;
    const repetir = crearControl('Pintar otra vez', ICONO_REPETIR, () => {
      cerrar();
      mostrarPintar(contenedor, dibujo, { ...opciones, pintadas: undefined });
    });
    botones.elemento.replaceChildren(repetir);
  }

  async function terminar(): Promise<void> {
    terminado = true;
    ayuda.disabled = true;
    sonarCelebracion();
    await celebrar(contenedor);
    salir();
  }

  function ejecutar(acciones: Accion[]): void {
    for (const accion of acciones) {
      if (accion.tipo === 'trazo') {
        botones.cambiarTrazo(true);
        trazar(accion.desde, accion.hasta);
      } else if (accion.tipo === 'pellizco') {
        lienzo.cambiarVista(
          aplicarPellizco(lienzo.vista, accion.antes, accion.ahora, lienzo.area, dibujo),
        );
      } else {
        botones.cambiarTrazo(false);
        guardar();
        if (!terminado && estaCompleto(estado)) void terminar();
      }
    }
  }

  function ubicar(evento: PointerEvent): Punto {
    const caja = lienzo.elemento.getBoundingClientRect();
    return ubicarEnCaja({ x: evento.clientX, y: evento.clientY }, caja, giroActual());
  }

  pantalla.addEventListener('pointerdown', (evento) => {
    const tocado = evento.target as Element;
    if (evento.button !== 0 || tocado.closest('.control')) return;
    pantalla.setPointerCapture(evento.pointerId);
    const boton = tocado.closest<HTMLElement>('[data-numero]');
    if (boton) {
      const numero = alternarColor(elegido, Number(boton.dataset['numero']));
      if (numero === null) soltarCon = evento.pointerId;
      else elegir(numero);
    }
    ejecutar(gestos.abajo(evento.pointerId, ubicar(evento), tocado === lienzo.elemento));
  });
  pantalla.addEventListener('pointermove', (evento) => {
    const intermedios = evento.getCoalescedEvents?.() ?? [];
    for (const paso of intermedios.length > 0 ? intermedios : [evento]) {
      ejecutar(gestos.mover(evento.pointerId, ubicar(paso)));
    }
  });
  for (const tipo of ['pointerup', 'pointercancel'] as const) {
    pantalla.addEventListener(tipo, (evento) => {
      ejecutar(gestos.arriba(evento.pointerId));
      if (evento.pointerId !== soltarCon) return;
      soltarCon = null;
      if (tipo === 'pointerup') elegir(null);
    });
  }
  // Con teclado no hay puntero: el clic llega con detail 0.
  botones.elemento.addEventListener('click', (evento) => {
    const boton = (evento.target as Element).closest<HTMLElement>('[data-numero]');
    if (evento.detail === 0 && boton)
      elegir(alternarColor(elegido, Number(boton.dataset['numero'])));
  });

  // Safari en iOS ignora parte de touch-action: aqui se frena el resto.
  for (const tipo of ['touchmove', 'gesturestart', 'dblclick', 'contextmenu']) {
    pantalla.addEventListener(tipo, (evento) => evento.preventDefault(), { passive: false });
  }

  function acomodar(): void {
    const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(pantalla);
    const ancho = pantalla.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    const alto = pantalla.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
    botones.acomodarEn(ancho, alto * FONDO_PALETA);
    lienzo.ajustar();
  }

  if (terminado) ofrecerRepetir();
  document.addEventListener('visibilitychange', guardarAlOcultar);
  contenedor.replaceChildren(pantalla);
  const observador = new ResizeObserver(acomodar);
  observador.observe(pantalla);
  // La negrita maxima es para los numeros del color elegido.
  Promise.all(
    ['800', '900'].map((peso) => document.fonts.load(`${peso} 16px ${FUENTE}`, '0123456789')),
  ).then(
    () => lienzo.redibujar(),
    () => undefined, // Sin la fuente se usa la del sistema.
  );
  reiniciarGuia();
}
