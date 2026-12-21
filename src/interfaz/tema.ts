import type { Tema } from '../logica/temas';

export function aplicarTema(tema: Tema): void {
  document.documentElement.dataset['tema'] = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colorTema('--fondo'));
}

/** El canvas no entiende variables de CSS: hay que darle el valor. */
export function colorTema(variable: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
}
