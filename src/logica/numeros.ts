/**
 * Convierte un caracter de `filas` en su numero de color.
 * `.` = 0 (vacio), `1`-`9` = 1-9, `a`-`o` = 10-24.
 */
export function caracterANumero(caracter: string): number {
  if (caracter === '.') return 0;
  if (/^[1-9]$/.test(caracter)) return Number(caracter);
  if (/^[a-o]$/.test(caracter)) return caracter.charCodeAt(0) - 'a'.charCodeAt(0) + 10;
  throw new Error(`Caracter no valido en el dibujo: "${caracter}"`);
}
