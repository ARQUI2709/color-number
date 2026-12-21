import { COLORES_POR_NIVEL, leerDibujo, type Dibujo } from './dibujo';
import { caracterANumero } from './numeros';
import { aFilas, numerar, vecinos, zonaDesde, type Rejilla } from './rejilla';

function aRejilla({ ancho, alto, filas }: Dibujo): Rejilla {
  return { ancho, alto, numeros: Uint8Array.from([...filas.join('')].map(caracterANumero)) };
}

function buscarZona(rejilla: Rejilla, x: number, y: number): number[] {
  const dentro = x >= 0 && y >= 0 && x < rejilla.ancho && y < rejilla.alto;
  return dentro ? zonaDesde(rejilla, y * rejilla.ancho + x) : [];
}

function exigirZona(rejilla: Rejilla, x: number, y: number): number[] {
  const zona = buscarZona(rejilla, x, y);
  if (zona.length === 0) throw new Error('Ahí no hay ningún color. Toca una zona del dibujo.');
  return zona;
}

function repintar(dibujo: Dibujo, rejilla: Rejilla, zona: number[], numero: number): Dibujo {
  const numeros = rejilla.numeros.slice();
  for (const indice of zona) numeros[indice] = numero;
  const final = numerar({ ...rejilla, numeros }, dibujo.paleta);
  const { minimo } = COLORES_POR_NIVEL[dibujo.dificultad];
  const quedan = final.paleta.length;
  if (quedan < minimo) {
    throw new Error(
      `No se puede: quedarían ${quedan} colores y este nivel necesita al menos ${minimo}.`,
    );
  }
  return leerDibujo({
    ...dibujo,
    version: dibujo.version + 1,
    paleta: final.paleta,
    filas: aFilas(final.rejilla),
  });
}

/** Indices de las casillas contiguas (4 vecinos) con el mismo numero; [] si es vacia. */
export function obtenerZona(dibujo: Dibujo, x: number, y: number): number[] {
  return buscarZona(aRejilla(dibujo), x, y);
}

/** Las tres devuelven un dibujo nuevo y numerado otra vez, o lanzan un error claro si ya no seria valido. */
export function cambiarColorZona(dibujo: Dibujo, x: number, y: number, numero: number): Dibujo {
  if (!Number.isInteger(numero) || numero < 1 || numero > dibujo.paleta.length) {
    throw new Error(`Elige un color del 1 al ${dibujo.paleta.length}.`);
  }
  const rejilla = aRejilla(dibujo);
  return repintar(dibujo, rejilla, exigirZona(rejilla, x, y), numero);
}

/** Une la zona a la vecina con la que comparte mas borde. */
export function unirZona(dibujo: Dibujo, x: number, y: number): Dibujo {
  const rejilla = aRejilla(dibujo);
  const zona = exigirZona(rejilla, x, y);
  const propio = rejilla.numeros[zona[0]!];
  // Un vecino aparece una vez por cada lado que comparte con la zona.
  const borde = zona
    .flatMap((indice) => vecinos(rejilla, indice))
    .filter((v) => rejilla.numeros[v] !== 0 && rejilla.numeros[v] !== propio);
  const revisadas = new Set<number>();
  let mejor = { numero: 0, lados: 0 };
  for (const inicio of borde) {
    if (revisadas.has(inicio)) continue;
    const vecina = new Set(zonaDesde(rejilla, inicio));
    for (const indice of vecina) revisadas.add(indice);
    const lados = borde.filter((v) => vecina.has(v)).length;
    if (lados > mejor.lados) mejor = { numero: rejilla.numeros[inicio]!, lados };
  }
  if (mejor.numero === 0) throw new Error('Esa zona está sola: no tiene una vecina para unirla.');
  return repintar(dibujo, rejilla, zona, mejor.numero);
}

export function borrarZona(dibujo: Dibujo, x: number, y: number): Dibujo {
  const rejilla = aRejilla(dibujo);
  return repintar(dibujo, rejilla, exigirZona(rejilla, x, y), 0);
}
