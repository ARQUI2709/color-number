import { SIN_COLOR, type Color } from './agrupar';
import { recorrerManchas } from './manchas';

/** Lineas del dibujo (contornos, sonrisas) separadas de las partes rellenas. */
export interface Trazos {
  /** Etiquetas como si las lineas no existieran: cada una toma el relleno de su lado. */
  relleno: Uint8Array;
  /** Color de la linea en su eje central y SIN_COLOR en el resto. */
  eje: Uint8Array;
  /** Grosor de la linea a la que pertenece cada pixel del eje, en pixeles. */
  grosor: Float32Array;
  grosorMayor: number;
}

const RECTO = 1;
const DIAGONAL = Math.SQRT2;
/** Un trozo mas corto que estas veces su grosor es una punta y no una linea. */
const LARGO_MINIMO = 7;
/**
 * Una linea es mas oscura que lo que separa. Una franja clara o entre dos tonos (el marco de una
 * oreja, un diente) solo es linea si tiene grosor parejo.
 */
const CONTACTO_OSCURO = 0.25;
const VARIACION = 0.2;

/** Baja cada distancia segun sus vecinos. Con `etiquetas`, solo pasa entre pixeles iguales. */
function propagar(distancia: Float32Array, ancho: number, etiquetas?: Uint8Array): void {
  const total = distancia.length;
  // Va hacia adelante y vuelve; en cada sentido mira los cuatro vecinos ya recorridos.
  for (const sentido of [1, -1]) {
    const [recto, lado, arriba, otroLado] = [1, ancho + 1, ancho, ancho - 1].map(
      (s) => s * sentido,
    );
    for (let k = 0; k < total; k++) {
      const i = sentido === 1 ? k : total - 1 - k;
      const actual = distancia[i]!;
      if (actual <= RECTO / 2) continue;
      const x = i % ancho;
      const hayAntes = sentido === 1 ? x > 0 : x < ancho - 1;
      const hayDespues = sentido === 1 ? x < ancho - 1 : x > 0;
      const hayFila = k >= ancho;
      let menor = actual;
      const propia = etiquetas ? etiquetas[i] : 0;
      if (hayAntes && (!etiquetas || etiquetas[i - recto!] === propia)) {
        menor = Math.min(menor, distancia[i - recto!]! + RECTO);
      }
      if (hayFila) {
        if (!etiquetas || etiquetas[i - arriba!] === propia) {
          menor = Math.min(menor, distancia[i - arriba!]! + RECTO);
        }
        if (hayAntes && (!etiquetas || etiquetas[i - lado!] === propia)) {
          menor = Math.min(menor, distancia[i - lado!]! + DIAGONAL);
        }
        if (hayDespues && (!etiquetas || etiquetas[i - otroLado!] === propia)) {
          menor = Math.min(menor, distancia[i - otroLado!]! + DIAGONAL);
        }
      }
      distancia[i] = menor;
    }
  }
}

/** Distancia de cada pixel al borde de su mancha de color. */
function medirProfundidad(etiquetas: Uint8Array, ancho: number): Float32Array {
  const profundidad = new Float32Array(etiquetas.length).fill(1e6);
  for (let i = 0; i < etiquetas.length; i++) {
    const propia = etiquetas[i]!;
    const x = i % ancho;
    if (
      x === 0 ||
      x === ancho - 1 ||
      etiquetas[i - 1] !== propia ||
      etiquetas[i + 1] !== propia ||
      etiquetas[i - ancho] !== propia ||
      etiquetas[i + ancho] !== propia
    ) {
      profundidad[i] = 0.5;
    }
  }
  propagar(profundidad, ancho);
  return profundidad;
}

/**
 * 1 en las manchas hechas sobre todo de lineas, como un contorno aunque toque la nariz. El borde
 * angosto de una parte rellena (el blanco del ojo junto a la pupila) no es una linea.
 */
function buscarFormadasPorLineas(
  etiquetas: Uint8Array,
  ancho: number,
  finos: Uint8Array,
): Uint8Array {
  const formadas = new Uint8Array(etiquetas.length);
  recorrerManchas(etiquetas, ancho, (cola, fin) => {
    let cuantos = 0;
    for (let k = 0; k < fin; k++) cuantos += finos[cola[k]!]!;
    if (cuantos * 2 >= fin) for (let k = 0; k < fin; k++) formadas[cola[k]!] = 1;
  });
  return formadas;
}

/** Separa las lineas de hasta `grosorMaximo` pixeles, que deben medir al menos `largoMinimo`. */
export function separarTrazos(
  etiquetas: Uint8Array,
  ancho: number,
  grosorMaximo: number,
  largoMinimo: number,
  colores: readonly Color[],
): Trazos {
  const total = etiquetas.length;
  const radio = grosorMaximo / 2;
  const profundidad = medirProfundidad(etiquetas, ancho);
  // Una parte es gruesa si en ella cabe un circulo de ese radio; lo demas son lineas y puntas.
  const alGrueso = profundidad.map((p) => (p >= radio ? 0 : 1e6));
  propagar(alGrueso, ancho, etiquetas);
  const finos = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (etiquetas[i] !== SIN_COLOR && alGrueso[i]! > radio + 1) finos[i] = 1;
  }

  const deLineas = buscarFormadasPorLineas(etiquetas, ancho, finos);

  const relleno = etiquetas.slice();
  const eje = new Uint8Array(total).fill(SIN_COLOR);
  const grosor = new Float32Array(total);
  let grosorMayor = 0;
  const vistas = new Uint8Array(total);
  const cola = new Int32Array(total);
  const esCresta = (i: number): boolean => {
    const p = profundidad[i]!;
    return (
      (p > (profundidad[i - 1] ?? 0) && p >= (profundidad[i + 1] ?? 0)) ||
      (p > (profundidad[i - ancho] ?? 0) && p >= (profundidad[i + ancho] ?? 0))
    );
  };
  for (let i = 0; i < total; i++) {
    if (!deLineas[i] || !finos[i] || vistas[i]) continue;
    let fin = 0;
    const crestas: number[] = [];
    let suma = 0;
    let cuadrados = 0;
    let contacto = 0;
    let oscuro = 0;
    const etiqueta = etiquetas[i]!;
    const luz = colores[etiqueta]!.lab[0];
    const comparar = (vecino: number): void => {
      const otra = etiquetas[vecino]!;
      if (otra === SIN_COLOR) return;
      contacto++;
      if (colores[otra]!.lab[0] < luz - 5) oscuro++;
    };
    const agregar = (vecino: number): void => {
      if (etiquetas[vecino] !== etiqueta) return comparar(vecino);
      if (vistas[vecino] || !finos[vecino]) return;
      vistas[vecino] = 1;
      cola[fin++] = vecino;
    };
    agregar(i);
    for (let inicio = 0; inicio < fin; inicio++) {
      const actual = cola[inicio]!;
      const x = actual % ancho;
      if (esCresta(actual)) {
        crestas.push(actual);
        suma += profundidad[actual]!;
        cuadrados += profundidad[actual]! ** 2;
      }
      if (x > 0) agregar(actual - 1);
      if (x < ancho - 1) agregar(actual + 1);
      if (actual >= ancho) agregar(actual - ancho);
      if (actual + ancho < total) agregar(actual + ancho);
    }
    if (crestas.length === 0) continue;
    // La profundidad va de 0.5 en 0.5: el medio pixel compensa los grosores pares.
    const medio = (2 * suma) / crestas.length + 0.5;
    const promedio = suma / crestas.length;
    const variacion = Math.sqrt(Math.max(0, cuadrados / crestas.length - promedio ** 2));
    const pareja = variacion <= promedio * VARIACION + 0.5;
    if (oscuro > contacto * CONTACTO_OSCURO && !pareja) continue;
    if (crestas.length < Math.max(largoMinimo, medio * LARGO_MINIMO)) continue;
    grosorMayor = Math.max(grosorMayor, medio);
    for (const cresta of crestas) {
      eje[cresta] = etiqueta;
      grosor[cresta] = medio;
    }
    for (let k = 0; k < fin; k++) relleno[cola[k]!] = TRAZO;
  }
  rellenar(relleno, ancho, cola);
  return { relleno, eje, grosor, grosorMayor };
}

const TRAZO = 254;

/** Cada pixel de linea toma el relleno mas cercano; el vacio no cuenta. */
function rellenar(relleno: Uint8Array, ancho: number, cola: Int32Array): void {
  let fin = 0;
  const esFuente = (i: number): boolean => relleno[i] !== TRAZO && relleno[i] !== SIN_COLOR;
  const recorrer = (i: number, visitar: (vecino: number) => void): void => {
    const x = i % ancho;
    if (x > 0) visitar(i - 1);
    if (x < ancho - 1) visitar(i + 1);
    if (i >= ancho) visitar(i - ancho);
    if (i + ancho < relleno.length) visitar(i + ancho);
  };
  for (let i = 0; i < relleno.length; i++) {
    if (!esFuente(i)) continue;
    let limita = false;
    recorrer(i, (vecino) => (limita ||= relleno[vecino] === TRAZO));
    if (limita) cola[fin++] = i;
  }
  for (let inicio = 0; inicio < fin; inicio++) {
    const i = cola[inicio]!;
    recorrer(i, (vecino) => {
      if (relleno[vecino] !== TRAZO) return;
      relleno[vecino] = relleno[i]!;
      cola[fin++] = vecino;
    });
  }
  // Una linea suelta, sin relleno al lado (una antena), queda vacia.
  for (let i = 0; i < relleno.length; i++) if (relleno[i] === TRAZO) relleno[i] = SIN_COLOR;
}
