import './celebracion.css';
import { ICONO_ESTRELLA } from './iconos';

export const DURACION_CELEBRACION_MS = 2600;

const PAPELITOS = 40;
const COLORES = ['--acento', '--principal', '--brillo', '--detalle', '--avance'];

/** Animacion de 2 a 3 s sobre la pantalla actual. Se resuelve al terminar y se limpia sola. */
export async function celebrar(contenedor: HTMLElement): Promise<void> {
  const fiesta = document.createElement('div');
  fiesta.className = 'celebracion';
  fiesta.setAttribute('role', 'img');
  fiesta.setAttribute('aria-label', '¡Dibujo terminado!');
  fiesta.addEventListener('contextmenu', (evento) => evento.preventDefault());

  for (let i = 0; i < PAPELITOS; i++) {
    const papelito = document.createElement('i');
    papelito.style.left = `${((i + Math.random()) / PAPELITOS) * 100}%`;
    papelito.style.setProperty('--color', `var(${COLORES[i % COLORES.length]})`);
    papelito.style.setProperty('--demora', `${Math.random() * 900}ms`);
    papelito.style.setProperty('--vueltas', `${Math.round(Math.random() * 720 - 360)}deg`);
    papelito.style.setProperty('--quieto', `${Math.random() * -95}%`);
    fiesta.append(papelito);
  }
  const estrella = document.createElement('span');
  estrella.className = 'estrella';
  estrella.innerHTML = ICONO_ESTRELLA;
  fiesta.append(estrella);
  contenedor.append(fiesta);

  // Con reloj y no con animationend, que no llega si la animacion no corre.
  await new Promise((resolver) => setTimeout(resolver, DURACION_CELEBRACION_MS));
  fiesta.remove();
}
