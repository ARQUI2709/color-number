import { giroActual } from './orientacion';

/** Hasta aqui es un toque; mas alla, un arrastre. */
const UMBRAL_PX = 8;
const FRENADO_MS = 325;
const VELOCIDAD_MINIMA = 0.02;
/** Si el dedo se detuvo antes de levantarse, la lista no sigue sola. */
const PAUSA_SIN_IMPULSO_MS = 60;

/**
 * Con la app girada, Chrome no desplaza una lista con el dedo porque compara el
 * movimiento con los ejes de la pantalla. Solo en ese caso se mueve a mano.
 */
export function desplazarGirado(lista: HTMLElement): void {
  let dedo: number | null = null;
  let arrastrando = false;
  let ultimo = 0;
  let momento = 0;
  let velocidad = 0;
  let posicion = 0;
  let cuadro = 0;

  /** Coordenada del dedo a lo largo de la lista, de arriba hacia abajo. */
  const ubicar = (evento: PointerEvent): number =>
    giroActual() === -90 ? evento.clientX : -evento.clientX;

  function mover(distancia: number): void {
    const limite = lista.scrollHeight - lista.clientHeight;
    posicion = Math.min(limite, Math.max(0, posicion + distancia));
    lista.scrollTop = posicion;
  }

  function seguir(antes: number): void {
    cuadro = requestAnimationFrame((ahora) => {
      cuadro = 0;
      const lapso = Math.max(0, ahora - antes);
      mover(velocidad * lapso);
      velocidad *= Math.exp(-lapso / FRENADO_MS);
      if (lista.isConnected && Math.abs(velocidad) > VELOCIDAD_MINIMA) seguir(ahora);
    });
  }

  lista.addEventListener('pointerdown', (evento) => {
    if (dedo !== null && !evento.isPrimary) return;
    // Tocar la lista en movimiento solo la detiene, sin abrir un dibujo.
    arrastrando = cuadro !== 0;
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    dedo = null;
    if (evento.pointerType === 'mouse' || giroActual() === 0) return;
    dedo = evento.pointerId;
    ultimo = ubicar(evento);
    momento = evento.timeStamp;
    velocidad = 0;
    posicion = lista.scrollTop;
  });

  lista.addEventListener('pointermove', (evento) => {
    if (evento.pointerId !== dedo) return;
    const distancia = ultimo - ubicar(evento);
    if (!arrastrando && Math.abs(distancia) < UMBRAL_PX) return;
    if (!arrastrando) lista.setPointerCapture(evento.pointerId);
    arrastrando = true;
    const lapso = Math.max(1, evento.timeStamp - momento);
    velocidad = 0.6 * (distancia / lapso) + 0.4 * velocidad;
    ultimo = ubicar(evento);
    momento = evento.timeStamp;
    mover(distancia);
  });

  lista.addEventListener('pointerup', (evento) => {
    if (evento.pointerId !== dedo) return;
    dedo = null;
    if (arrastrando && evento.timeStamp - momento < PAUSA_SIN_IMPULSO_MS) seguir(performance.now());
  });
  lista.addEventListener('pointercancel', (evento) => {
    if (evento.pointerId === dedo) dedo = null;
  });

  lista.addEventListener(
    'click',
    (evento) => {
      // Con teclado no hay arrastre: el clic llega con detail 0.
      if (arrastrando && evento.detail !== 0) evento.stopPropagation();
    },
    { capture: true },
  );
}
