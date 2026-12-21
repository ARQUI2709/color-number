import type { Dibujo } from '../logica/dibujo';
import { recortarSegmento, type Punto } from '../logica/geometria';
import { Gestos, type Accion } from '../logica/gestos';
import { buscarObjetivo, DURACION_AYUDA_MS, ESPERA_GUIA_MS } from '../logica/guia';
import {
  buscarPendientes,
  crearEstado,
  estaCompleto,
  pintarTrazo,
  RADIO_PINCEL_PX,
} from '../logica/pintar';
import { ubicarEnCaja } from '../logica/orientacion';
import { aCasillas, aplicarPellizco } from '../logica/vista';
import { Botones } from './botones';
import { ICONO_AYUDA, ICONO_REPETIR } from './iconos';
import { FUENTE, Lienzo } from './lienzo';
import { giroActual } from './orientacion';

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

export function mostrarPintar(contenedor: HTMLElement, dibujo: Dibujo): void {
  const estado = crearEstado(dibujo);
  const gestos = new Gestos();
  const lienzo = new Lienzo(estado);
  const botones = new Botones(estado);
  let elegido: number | null = null;
  let esperaGuia = 0;
  let finAyuda = 0;

  const pantalla = document.createElement('div');
  pantalla.className = 'pantalla';
  const barra = document.createElement('div');
  barra.className = 'barra';
  const ayuda = crearControl('Ayuda', ICONO_AYUDA, ayudar);
  barra.append(ayuda);
  pantalla.append(barra, lienzo.elemento, botones.elemento);

  function brillar(): void {
    const objetivo = buscarObjetivo(estado, elegido);
    lienzo.resaltar(objetivo?.tipo === 'casillas' ? objetivo.indices : []);
    botones.brillar(objetivo?.tipo === 'boton' ? objetivo.numero : null);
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

  function elegir(numero: number): void {
    elegido = numero;
    botones.elegir(numero);
    reiniciarGuia();
  }

  function trazar(desde: Punto, hasta: Punto): void {
    if (elegido === null) return;
    // Al ampliar, el dibujo sigue por debajo de los botones: ahi no se pinta.
    const visible = recortarSegmento(desde, hasta, 0, 0, lienzo.area.ancho, lienzo.area.alto);
    if (!visible) return;
    const [a, b] = visible.map((punto) => aCasillas(punto, lienzo.vista)) as [Punto, Punto];
    const nuevas = pintarTrazo(estado, a, b, elegido, RADIO_PINCEL_PX / lienzo.vista.escala);
    if (nuevas.length === 0) return;

    lienzo.actualizar(nuevas);
    botones.actualizar(elegido);
    if (buscarPendientes(estado, elegido).length === 0) {
      botones.completar(elegido);
      elegido = null;
    }
    reiniciarGuia();
  }

  function terminar(): void {
    // Provisional: la celebracion llega en el hito 6 y la galeria en el 3.
    ayuda.disabled = true;
    const repetir = crearControl('Pintar otra vez', ICONO_REPETIR, () => {
      clearTimeout(esperaGuia);
      observador.disconnect();
      lienzo.detener();
      mostrarPintar(contenedor, dibujo);
    });
    botones.elemento.replaceChildren(repetir);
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
        if (estaCompleto(estado) && !ayuda.disabled) terminar();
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
    if (boton) elegir(Number(boton.dataset['numero']));
    ejecutar(gestos.abajo(evento.pointerId, ubicar(evento), tocado === lienzo.elemento));
  });
  pantalla.addEventListener('pointermove', (evento) => {
    const intermedios = evento.getCoalescedEvents?.() ?? [];
    for (const paso of intermedios.length > 0 ? intermedios : [evento]) {
      ejecutar(gestos.mover(evento.pointerId, ubicar(paso)));
    }
  });
  for (const tipo of ['pointerup', 'pointercancel'] as const) {
    pantalla.addEventListener(tipo, (evento) => ejecutar(gestos.arriba(evento.pointerId)));
  }
  // Con teclado no hay puntero: el clic llega con detail 0.
  botones.elemento.addEventListener('click', (evento) => {
    const boton = (evento.target as Element).closest<HTMLElement>('[data-numero]');
    if (evento.detail === 0 && boton) elegir(Number(boton.dataset['numero']));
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

  contenedor.replaceChildren(pantalla);
  const observador = new ResizeObserver(acomodar);
  observador.observe(pantalla);
  document.fonts.load(`800 16px ${FUENTE}`, '0123456789').then(
    () => lienzo.redibujar(),
    () => undefined, // Sin la fuente se usa la del sistema.
  );
  reiniciarGuia();
}
