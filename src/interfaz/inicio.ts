/** Pantalla provisional del hito 1; la reemplaza el lienzo en el hito 2. */
export function mostrarInicio(contenedor: HTMLElement): void {
  const titulo = document.createElement('h1');
  titulo.textContent = 'color-number';

  const muestra = document.createElement('div');
  muestra.className = 'muestra';
  for (let numero = 1; numero <= 5; numero++) {
    const casilla = document.createElement('span');
    casilla.className = `casilla color-${numero}`;
    casilla.textContent = String(numero);
    muestra.append(casilla);
  }

  contenedor.replaceChildren(titulo, muestra);
}
