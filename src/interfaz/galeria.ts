import './galeria.css';
import type { Progreso } from '../datos/progreso';
import type { Dibujo } from '../logica/dibujo';
import { buscarEnCurso, ordenarGaleria, progresoUtil } from '../logica/orden';
import { desplazarGirado } from './desplazamiento';
import { ICONO_ADULTOS, ICONO_ESTRELLA } from './iconos';
import { ajustarMiniatura, crearMiniatura } from './miniatura';

export const ESPERA_ADULTOS_MS = 3000;

/** Parte de la tarjeta que ocupa la miniatura. */
const PROPORCION_MINIATURA = 0.86;

export interface OpcionesGaleria {
  /** Propios primero y luego los incluidos, en orden sugerido. */
  dibujos: Dibujo[];
  progresos: Map<string, Progreso>;
  alElegir: (dibujo: Dibujo) => void;
  /** Se llama tras mantener presionado 3 s el boton de adultos. */
  alAbrirAdultos: () => void;
}

export function mostrarGaleria(contenedor: HTMLElement, opciones: OpcionesGaleria): void {
  const { dibujos, progresos, alElegir, alAbrirAdultos } = opciones;
  const enCurso = buscarEnCurso(dibujos, progresos);

  const galeria = document.createElement('div');
  galeria.className = 'galeria';
  galeria.addEventListener('contextmenu', (evento) => evento.preventDefault());
  const barra = document.createElement('div');
  barra.className = 'galeria-barra';
  barra.append(crearBotonAdultos(alAbrirAdultos));

  const rejilla = document.createElement('div');
  rejilla.className = 'rejilla';
  const miniaturas: HTMLCanvasElement[] = [];
  for (const dibujo of ordenarGaleria(dibujos, progresos)) {
    const progreso = progresoUtil(dibujo, progresos);
    const miniatura = crearMiniatura(dibujo, progreso?.pintadas);
    miniaturas.push(miniatura);

    const tarjeta = document.createElement('button');
    tarjeta.type = 'button';
    tarjeta.className = 'tarjeta';
    tarjeta.dataset['dibujo'] = dibujo.id;
    tarjeta.setAttribute('aria-label', dibujo.titulo);
    tarjeta.append(miniatura);
    tarjeta.classList.toggle('en-curso', dibujo === enCurso);
    if (progreso?.completado) {
      tarjeta.setAttribute('aria-label', `${dibujo.titulo}, terminado`);
      const marca = document.createElement('span');
      marca.className = 'terminado';
      marca.innerHTML = ICONO_ESTRELLA;
      tarjeta.append(marca);
    }
    tarjeta.addEventListener('click', () => alElegir(dibujo));
    rejilla.append(tarjeta);
  }

  const desplazable = document.createElement('div');
  desplazable.className = 'galeria-lista';
  desplazable.append(rejilla);
  desplazarGirado(desplazable);
  galeria.append(barra, desplazable);
  contenedor.replaceChildren(galeria);

  const observador = new ResizeObserver(() => {
    if (!galeria.isConnected) return observador.disconnect();
    // clientWidth no cambia cuando la app esta girada.
    const lado = rejilla.querySelector('.tarjeta')?.clientWidth ?? 0;
    miniaturas.forEach((m) => ajustarMiniatura(m, lado * PROPORCION_MINIATURA));
  });
  observador.observe(rejilla);
}

/** Un toque simple no hace nada: el nino no debe entrar por accidente. */
function crearBotonAdultos(alAbrir: () => void): HTMLButtonElement {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'boton-adultos';
  boton.setAttribute('aria-label', 'Zona de adultos: mantener presionado 3 segundos');
  boton.innerHTML = `
    <svg class="espera" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" pathLength="100" transform="rotate(-90 50 50)" />
    </svg>${ICONO_ADULTOS}`;
  boton.style.setProperty('--espera', `${ESPERA_ADULTOS_MS}ms`);
  let espera = 0;

  function cancelar(): void {
    clearTimeout(espera);
    boton.classList.remove('presionado');
  }

  function empezar(): void {
    cancelar();
    boton.classList.add('presionado');
    espera = window.setTimeout(() => {
      cancelar();
      // Otro dedo pudo abrir un dibujo mientras tanto.
      if (boton.isConnected) alAbrir();
    }, ESPERA_ADULTOS_MS);
  }

  boton.addEventListener('pointerdown', (evento) => {
    if (evento.button !== 0) return;
    // Al tactil se le captura el puntero solo: sin soltarlo no se sabe si el dedo sale.
    if (boton.hasPointerCapture(evento.pointerId)) boton.releasePointerCapture(evento.pointerId);
    empezar();
  });
  for (const tipo of ['pointerup', 'pointercancel', 'pointerleave', 'keyup', 'blur']) {
    boton.addEventListener(tipo, cancelar);
  }
  boton.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter' && evento.key !== ' ') return;
    evento.preventDefault();
    if (!evento.repeat) empezar();
  });
  return boton;
}
