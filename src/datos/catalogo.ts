import { leerDibujo, type Dibujo } from '../logica/dibujo';

async function cargarJson(nombre: string): Promise<unknown> {
  const respuesta = await fetch(`${import.meta.env.BASE_URL}dibujos/${nombre}.json`);
  if (!respuesta.ok) throw new Error(`No se pudo cargar "${nombre}" (${respuesta.status})`);
  return respuesta.json();
}

export async function cargarDibujo(id: string): Promise<Dibujo> {
  return leerDibujo(await cargarJson(id));
}

/**
 * Dibujos incluidos, en el orden sugerido de `public/dibujos/catalogo.json`. Omite los que
 * fallen; rechaza solo si no queda ninguno.
 */
export async function listarIncluidos(): Promise<Dibujo[]> {
  const ids = await cargarJson('catalogo');
  if (!Array.isArray(ids)) throw new Error('El catalogo debe ser una lista de ids');
  const cargas = await Promise.allSettled(ids.map((id) => cargarDibujo(String(id))));
  const dibujos: Dibujo[] = [];
  cargas.forEach((carga, i) => {
    if (carga.status === 'fulfilled') dibujos.push(carga.value);
    else console.warn(`Se omite el dibujo "${ids[i]}"`, carga.reason);
  });
  if (dibujos.length === 0) throw new Error('No se pudo cargar ningun dibujo');
  return dibujos;
}
