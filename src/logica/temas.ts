/** Colores de la interfaz: sus valores estan en estilos.css. El primero es el inicial. */
export const TEMAS = [
  { id: 'cielo', nombre: 'Cielo' },
  { id: 'selva', nombre: 'Selva' },
  { id: 'arcoiris', nombre: 'Arcoíris' },
] as const;

export type Tema = (typeof TEMAS)[number]['id'];

export const TEMA_INICIAL: Tema = TEMAS[0].id;

export function esTema(valor: unknown): valor is Tema {
  return TEMAS.some(({ id }) => id === valor);
}
