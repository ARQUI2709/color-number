import { calcularGiro, type Giro } from '../logica/orientacion';

export function giroActual(): Giro {
  // Safari anterior a iOS 16.4 no tiene screen.orientation.
  const orientacion = screen.orientation as ScreenOrientation | undefined;
  const angulo = orientacion?.angle ?? Number(window.orientation ?? 0);
  return calcularGiro(window.innerWidth, window.innerHeight, angulo);
}

/**
 * Safari en iOS no deja bloquear la orientacion desde una web: al acostar el
 * dispositivo, la app se gira en sentido contrario y queda siempre en vertical.
 */
export function mantenerVertical(contenedor: HTMLElement): void {
  const girar = (): void => {
    const giro = giroActual();
    contenedor.classList.toggle('giro-izquierda', giro === -90);
    contenedor.classList.toggle('giro-derecha', giro === 90);
  };
  window.addEventListener('resize', girar);
  // Pasar de un lado acostado al otro no cambia el tamano de la ventana.
  window.addEventListener('orientationchange', girar);
  (screen.orientation as ScreenOrientation | undefined)?.addEventListener('change', girar);
  girar();
}
