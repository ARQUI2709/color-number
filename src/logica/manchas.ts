import { SIN_COLOR } from './agrupar';

/** Llama a `visitar` por cada grupo de pixeles contiguos de igual etiqueta: cola[0] a cola[fin-1]. */
export function recorrerManchas(
  etiquetas: Uint8Array,
  ancho: number,
  visitar: (cola: Int32Array, fin: number) => void,
): void {
  const total = etiquetas.length;
  const vistas = new Uint8Array(total);
  const cola = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    const etiqueta = etiquetas[i]!;
    if (vistas[i] || etiqueta === SIN_COLOR) continue;
    vistas[i] = 1;
    cola[0] = i;
    let fin = 1;
    for (let inicio = 0; inicio < fin; inicio++) {
      const actual = cola[inicio]!;
      const x = actual % ancho;
      for (let lado = 0; lado < 4; lado++) {
        if ((lado === 0 && x === 0) || (lado === 1 && x === ancho - 1)) continue;
        const vecino = actual + (lado === 0 ? -1 : lado === 1 ? 1 : lado === 2 ? -ancho : ancho);
        if (vecino < 0 || vecino >= total) continue;
        if (vistas[vecino] || etiquetas[vecino] !== etiqueta) continue;
        vistas[vecino] = 1;
        cola[fin++] = vecino;
      }
    }
    visitar(cola, fin);
  }
}
