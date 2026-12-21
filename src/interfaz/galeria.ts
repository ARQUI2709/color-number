import './galeria.css';
import type { Progreso } from '../datos/progreso';
import type { Dibujo } from '../logica/dibujo';
import { buscarEnCurso, ordenarGaleria, progresoUtil } from '../logica/orden';
import { desplazarGirado } from './desplazamiento';
import { ICONO_ADULTOS, ICONO_ESTRELLA } from './iconos';
import { ajustarMiniatura, crearMiniatura } from './miniatura';

/** Parte de la tarjeta que ocupa la miniatura. */
const PROPORCION_MINIATURA = 0.86;

export interface OpcionesGaleria {
  /** Propios primero y luego los incluidos, en orden sugerido. */
  dibujos: Dibujo[];
  progresos: Map<string, Progreso>;
  alElegir: (dibujo: Dibujo) => void;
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

function crearBotonAdultos(alAbrir: () => void): HTMLButtonElement {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'boton-adultos';
  boton.setAttribute('aria-label', 'Zona de adultos');
  boton.innerHTML = ICONO_ADULTOS;
  boton.addEventListener('click', alAbrir);
  return boton;
}
