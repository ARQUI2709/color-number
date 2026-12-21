export interface Suma {
  a: number;
  b: number;
}

/** Las unidades siempre llevan (suman mas de 10): un preescolar no la resuelve contando dedos. */
export function crearSuma(azar: () => number = Math.random): Suma {
  const entre = (minimo: number, maximo: number): number =>
    minimo + Math.floor(azar() * (maximo - minimo + 1));
  const unidadA = entre(4, 9);
  const unidadB = entre(11 - unidadA, 9);
  return { a: entre(1, 4) * 10 + unidadA, b: entre(1, 4) * 10 + unidadB };
}

/** Otra suma distinta de la anterior, para que no sirva insistir. */
export function cambiarSuma(anterior: Suma, azar: () => number = Math.random): Suma {
  const nueva = crearSuma(azar);
  if (nueva.a !== anterior.a || nueva.b !== anterior.b) return nueva;
  return { a: nueva.a >= 40 ? nueva.a - 10 : nueva.a + 10, b: nueva.b };
}

export function esCorrecta({ a, b }: Suma, respuesta: string): boolean {
  return /^\d+$/.test(respuesta) && Number(respuesta) === a + b;
}
