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

/** Inversa de `caracterANumero`. */
export function numeroACaracter(numero: number): string {
  const caracter = '.123456789abcdefghijklmno'[numero];
  if (caracter === undefined) throw new Error(`Numero de color no valido: ${numero}`);
  return caracter;
}
