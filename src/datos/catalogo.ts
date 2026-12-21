import { leerDibujo, type Dibujo } from '../logica/dibujo';

export async function cargarDibujo(id: string): Promise<Dibujo> {
  const respuesta = await fetch(`${import.meta.env.BASE_URL}dibujos/${id}.json`);
  if (!respuesta.ok) throw new Error(`No se pudo cargar "${id}" (${respuesta.status})`);
  return leerDibujo(await respuesta.json());
}
