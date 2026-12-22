import { crearColor, type Color } from './agrupar';
import type { PixelesRGBA } from './convertir';
import { diferencia2000, rgbALab, type Lab } from './lab';
import {
  abrir,
  adelgazar,
  dilatar,
  filtrarManchas,
  quitarPequenas,
  transformarDistancia,
} from './mascaras';
import type { Rejilla } from './rejilla';

/**
 * Convertidor "por regiones + contorno" del nivel dificil. La imagen se parte en zonas de
 * color parecido (Felzenszwalb), cada casilla toma la zona que mas ocupa (sin promediar: no
 * crea tonos), la paleta sale de esas zonas con una distancia minima entre colores y los
 * contornos oscuros y delgados se dibujan aparte, como lineas continuas de una casilla.
 */

/** Grupos de figura mas chicos que esto (pixeles) son motas sueltas. */
const MOTA = 30;
/** Felzenszwalb: escala en casillas y suavizado previo. */
const ESCALA_POR_CASILLA = 8;
const SIGMA = 0.6;
const TAMANO_MINIMO = 0.15;
/** Zonas vecinas con color medio mas cercano que esto (RGB) son la misma. */
const UNIR_VECINAS = 14;
/** Luz por debajo de la cual un pixel es tinta de contorno. */
const LUZ_TINTA = 22;
/**
 * En casillas: lo oscuro mas grueso que esto es relleno y no linea; una linea gruesa que cae
 * entre dos casillas se cortaria si fuera zona. Alcance de la linea hacia los lados.
 */
const GROSOR_TINTA = 0.6;
const ALCANCE_TINTA = 0.8;
const LARGO_TINTA = 2;
/** Una mancha oscura que cabe en este lado (casillas) es un detalle (pupila), no una linea. */
const MANCHA_TINTA = 2.5;
/** Trazo que se dibuja para medir cuanto cubre cada casilla, y parte que debe cubrir. */
const TRAZO = 0.25;
const COBERTURA = 0.22;
/** Una zona mas delgada que esto (casillas) y larga es una linea: se la come la vecina. */
const ANCHO_LINEA = 1;
const LARGO_LINEA = 6;
/** Peso de la luz en la diferencia de colores de la paleta (CIEDE2000 con kL). */
export const PESO_LUZ = 0.75;
const VUELTAS_PALETA = 3;
/** Un contorno reusa un color de la paleta si se parece mas que esto. */
const MISMA_TINTA = 12;
/** Limpieza final: mota que contrasta menos que esto con sus vecinas se une a ellas. */
const CONTRASTE_LIMPIEZA = 40;
const VUELTAS_LIMPIEZA = 2;
const MAYORIA = 6;

function desenfocar(rgb: Float32Array, ancho: number, alto: number, sigma: number): Float32Array {
  const radio = Math.ceil(4 * sigma);
  const nucleo = Float32Array.from({ length: 2 * radio + 1 }, (_, i) =>
    Math.exp(-((i - radio) ** 2) / (2 * sigma * sigma)),
  );
  const suma = nucleo.reduce((a, b) => a + b, 0);
  for (let i = 0; i < nucleo.length; i++) nucleo[i]! /= suma;
  // Los bordes se reflejan, como en scipy: tabla de posiciones para no calcularlo cada vez.
  const reflejos = (n: number): Int32Array =>
    Int32Array.from({ length: n + 2 * radio }, (_, k) => {
      let i = k - radio;
      while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1;
      return i;
    });
  const enX = reflejos(ancho);
  const enY = reflejos(alto);
  const medio = new Float32Array(rgb.length);
  const salida = new Float32Array(rgb.length);
  for (let y = 0; y < alto; y++) {
    const fila = y * ancho;
    for (let x = 0; x < ancho; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < nucleo.length; k++) {
        const i = (fila + enX[x + k]!) * 3;
        const w = nucleo[k]!;
        r += w * rgb[i]!;
        g += w * rgb[i + 1]!;
        b += w * rgb[i + 2]!;
      }
      const o = (fila + x) * 3;
      medio[o] = r;
      medio[o + 1] = g;
      medio[o + 2] = b;
    }
  }
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < nucleo.length; k++) {
        const i = (enY[y + k]! * ancho + x) * 3;
        const w = nucleo[k]!;
        r += w * medio[i]!;
        g += w * medio[i + 1]!;
        b += w * medio[i + 2]!;
      }
      const o = (y * ancho + x) * 3;
      salida[o] = r;
      salida[o + 1] = g;
      salida[o + 2] = b;
    }
  }
  return salida;
}

/** Primer pixel cuyo centro queda en `v` o despues: asi las casillas no se cargan a un lado. */
function borde(v: number): number {
  return Math.ceil(v - 0.5);
}

/** Union de conjuntos con tamano y "diferencia interna" de cada grupo. */
class Conjuntos {
  padre: Int32Array;
  tamano: Int32Array;
  interna: Float64Array;
  constructor(n: number) {
    this.padre = Int32Array.from({ length: n }, (_, i) => i);
    this.tamano = new Int32Array(n).fill(1);
    this.interna = new Float64Array(n);
  }
  raiz(i: number): number {
    const padre = this.padre;
    while (padre[i] !== i) {
      padre[i] = padre[padre[i]!]!;
      i = padre[i]!;
    }
    return i;
  }
  unir(a: number, b: number, costo: number): number {
    if (this.tamano[a]! < this.tamano[b]!) [a, b] = [b, a];
    this.padre[b] = a;
    this.tamano[a]! += this.tamano[b]!;
    this.interna[a] = costo;
    return a;
  }
}

/** Numera las raices de 1 en adelante, en orden de aparicion; 0 fuera de la figura. */
function compactar(raiz: (p: number) => number, figura: Uint8Array): Int32Array {
  const nuevo = new Map<number, number>();
  const zonas = new Int32Array(figura.length);
  for (let p = 0; p < figura.length; p++) {
    if (!figura[p]) continue;
    const r = raiz(p);
    let n = nuevo.get(r);
    if (n === undefined) nuevo.set(r, (n = nuevo.size + 1));
    zonas[p] = n;
  }
  return zonas;
}

const PASOS_COSTO = 16;

/**
 * Segmentacion por grafos de Felzenszwalb y Huttenlocher (2004), como la de scikit-image:
 * aristas a los 8 vecinos con la diferencia RGB (0-255) tras un suavizado gaussiano,
 * ordenadas de menor a mayor; dos zonas se unen si la arista no supera la diferencia interna
 * de ninguna mas `escala / tamano`. Luego las zonas de menos de `minimo` pixeles se unen a la
 * vecina por la arista mas barata. Solo cuenta lo que esta en `figura`.
 * Devuelve la zona de cada pixel, de 1 en adelante; 0 fuera de la figura.
 */
export function segmentar(
  { ancho, alto, datos }: PixelesRGBA,
  figura: Uint8Array,
  escala: number,
  minimo: number,
  sigma = SIGMA,
): Int32Array {
  const total = ancho * alto;
  const rgb = new Float32Array(total * 3);
  for (let p = 0; p < total; p++) {
    // Lo transparente cuenta como blanco.
    const a = datos[p * 4 + 3]! / 255;
    for (let c = 0; c < 3; c++) rgb[p * 3 + c] = datos[p * 4 + c]! * a + 255 * (1 - a);
  }
  const suave = sigma > 0 ? desenfocar(rgb, ancho, alto, sigma) : rgb;
  // Aristas: derecha, abajo, abajo a la derecha y abajo a la izquierda.
  const saltos = [1, ancho, ancho + 1, ancho - 1];
  const aristas = new Int32Array(total * 4);
  const costos = new Float32Array(total * 4);
  let n = 0;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const p = y * ancho + x;
      if (!figura[p]) continue;
      for (let d = 0; d < 4; d++) {
        if (d !== 0 && y === alto - 1) continue;
        if ((d === 0 || d === 2) && x === ancho - 1) continue;
        if (d === 3 && x === 0) continue;
        const q = p + saltos[d]!;
        if (!figura[q]) continue;
        const dr = suave[p * 3]! - suave[q * 3]!;
        const dg = suave[p * 3 + 1]! - suave[q * 3 + 1]!;
        const db = suave[p * 3 + 2]! - suave[q * 3 + 2]!;
        aristas[n] = p * 4 + d;
        costos[n] = Math.sqrt(dr * dr + dg * dg + db * db);
        n++;
      }
    }
  }
  // Orden por cubetas de 1/16: lineal y repetible (dentro de una cubeta, por posicion).
  const cubetas = Math.ceil(442 * PASOS_COSTO) + 1;
  const inicio = new Int32Array(cubetas + 1);
  const cubeta = new Int32Array(n);
  for (let e = 0; e < n; e++) {
    cubeta[e] = Math.min(cubetas - 1, Math.floor(costos[e]! * PASOS_COSTO));
    inicio[cubeta[e]! + 1]!++;
  }
  for (let b = 0; b < cubetas; b++) inicio[b + 1]! += inicio[b]!;
  const orden = new Int32Array(n);
  for (let e = 0; e < n; e++) orden[inicio[cubeta[e]!]!++] = e;

  const conjuntos = new Conjuntos(total);
  const extremos = (e: number): [number, number] => {
    const p = aristas[e]! >> 2;
    return [p, p + saltos[aristas[e]! & 3]!];
  };
  for (let k = 0; k < n; k++) {
    const e = orden[k]!;
    const [p, q] = extremos(e);
    const a = conjuntos.raiz(p);
    const b = conjuntos.raiz(q);
    if (a === b) continue;
    const costo = costos[e]!;
    const limiteA = conjuntos.interna[a]! + escala / conjuntos.tamano[a]!;
    const limiteB = conjuntos.interna[b]! + escala / conjuntos.tamano[b]!;
    if (costo < Math.min(limiteA, limiteB)) conjuntos.unir(a, b, costo);
  }
  for (let k = 0; k < n; k++) {
    const [p, q] = extremos(orden[k]!);
    const a = conjuntos.raiz(p);
    const b = conjuntos.raiz(q);
    if (a !== b && (conjuntos.tamano[a]! < minimo || conjuntos.tamano[b]! < minimo)) {
      conjuntos.unir(
        a,
        b,
        conjuntos.interna[conjuntos.tamano[a]! >= conjuntos.tamano[b]! ? a : b]!,
      );
    }
  }
  return compactar((p) => conjuntos.raiz(p), figura);
}

/**
 * Une zonas vecinas (8 vecinos) cuyo color medio difiere menos que `umbral` en RGB, como
 * cortar por umbral un grafo de adyacencia de regiones.
 */
export function unirVecinas(
  zonas: Int32Array,
  { ancho, alto, datos }: PixelesRGBA,
  umbral: number,
): Int32Array {
  let cuantas = 0;
  for (const z of zonas) cuantas = Math.max(cuantas, z);
  const sumas = new Float64Array((cuantas + 1) * 4);
  for (let p = 0; p < zonas.length; p++) {
    const z = zonas[p]!;
    if (!z) continue;
    const a = datos[p * 4 + 3]! / 255;
    for (let c = 0; c < 3; c++) sumas[z * 4 + c]! += datos[p * 4 + c]! * a + 255 * (1 - a);
    sumas[z * 4 + 3]!++;
  }
  const medias = new Float64Array((cuantas + 1) * 3);
  for (let z = 1; z <= cuantas; z++) {
    for (let c = 0; c < 3; c++) medias[z * 3 + c] = sumas[z * 4 + c]! / sumas[z * 4 + 3]!;
  }
  const umbral2 = umbral * umbral;
  const conjuntos = new Conjuntos(cuantas + 1);
  const probar = (a: number, b: number): void => {
    if (!b || b === a) return;
    const dr = medias[a * 3]! - medias[b * 3]!;
    const dg = medias[a * 3 + 1]! - medias[b * 3 + 1]!;
    const db = medias[a * 3 + 2]! - medias[b * 3 + 2]!;
    if (dr * dr + dg * dg + db * db >= umbral2) return;
    const ra = conjuntos.raiz(a);
    const rb = conjuntos.raiz(b);
    if (ra !== rb) conjuntos.unir(ra, rb, 0);
  };
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const p = y * ancho + x;
      const a = zonas[p]!;
      if (!a) continue;
      if (x < ancho - 1) probar(a, zonas[p + 1]!);
      if (y < alto - 1) {
        probar(a, zonas[p + ancho]!);
        if (x < ancho - 1) probar(a, zonas[p + ancho + 1]!);
        if (x > 0) probar(a, zonas[p + ancho - 1]!);
      }
    }
  }
  const figura = Uint8Array.from(zonas, (z) => (z ? 1 : 0));
  return compactar((p) => conjuntos.raiz(zonas[p]!), figura);
}

/**
 * Elige hasta `k` colores de mayor a menor peso, sin aceptar uno a menos de `minima`
 * (CIEDE2000) de los ya elegidos. Luego, unas vueltas: cada color se asigna al mas cercano y
 * cada grupo toma su color mas pesado (no el promedio, que crearia tonos). Al final ningun par
 * queda por debajo de `minima`: el mas liviano se une al otro.
 * Devuelve la paleta y, para cada color de entrada, su posicion en ella.
 */
export function elegirPaleta(
  labs: readonly Lab[],
  pesos: readonly number[],
  k: number,
  minima: number,
): { paleta: Lab[]; asignacion: number[] } {
  if (labs.length === 0) return { paleta: [], asignacion: [] };
  const distancia = (a: Lab, b: Lab): number => diferencia2000(a, b, PESO_LUZ);
  const orden = labs.map((_, i) => i).sort((a, b) => pesos[b]! - pesos[a]! || a - b);
  let paleta: Lab[] = [];
  for (const i of orden) {
    if (paleta.length >= k) break;
    if (paleta.every((color) => distancia(labs[i]!, color) >= minima)) paleta.push(labs[i]!);
  }
  const asignar = (): number[] =>
    labs.map((lab) => {
      let mejor = 0;
      let menor = Infinity;
      paleta.forEach((color, j) => {
        const d = distancia(lab, color);
        if (d < menor) [menor, mejor] = [d, j];
      });
      return mejor;
    });
  for (let vuelta = 0; vuelta < VUELTAS_PALETA; vuelta++) {
    const asignacion = asignar();
    paleta = paleta.map((color, j) => {
      let mayor = -1;
      let elegido = color;
      asignacion.forEach((a, i) => {
        if (a === j && pesos[i]! > mayor) [mayor, elegido] = [pesos[i]!, labs[i]!];
      });
      return elegido;
    });
  }
  // Las vueltas pueden acercar dos colores: se vuelve a exigir la distancia minima.
  for (;;) {
    const asignacion = asignar();
    const peso = paleta.map(() => 0);
    asignacion.forEach((a, i) => (peso[a]! += pesos[i]!));
    let par: [number, number] | null = null;
    let menor = minima;
    for (let a = 0; a < paleta.length; a++) {
      for (let b = a + 1; b < paleta.length; b++) {
        const d = distancia(paleta[a]!, paleta[b]!);
        if (d < menor) [menor, par] = [d, [a, b]];
      }
    }
    if (!par) return { paleta, asignacion };
    const sale = peso[par[0]]! < peso[par[1]]! ? par[0] : par[1];
    paleta = paleta.filter((_, j) => j !== sale);
  }
}

/** Mediana de cada canal Lab de los pixeles dados (como mucho unos miles, repartidos). */
function mediana(pixeles: Int32Array, desde: number, hasta: number, lab: Float32Array): Lab {
  const cuantos = hasta - desde;
  const paso = Math.max(1, Math.floor(cuantos / 4000));
  const n = Math.ceil(cuantos / paso);
  const valores = new Float32Array(n);
  const canal = (c: number): number => {
    for (let k = 0; k < n; k++) valores[k] = lab[pixeles[desde + k * paso]! * 3 + c]!;
    valores.sort();
    return n % 2 ? valores[(n - 1) / 2]! : (valores[n / 2 - 1]! + valores[n / 2]!) / 2;
  };
  return [canal(0), canal(1), canal(2)];
}

/** Mayoria de 8 vecinas y motas sueltas a la vecina mas comun, salvo detalles contrastados. */
function limpiar(rejilla: Rejilla, paleta: readonly Lab[]): void {
  const { ancho, alto } = rejilla;
  const cuenta = new Int32Array(paleta.length + 1);
  for (let vuelta = 0; vuelta < VUELTAS_LIMPIEZA; vuelta++) {
    const antes = rejilla.numeros.slice();
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const propio = antes[y * ancho + x]!;
        if (!propio) continue;
        cuenta.fill(0);
        let vecinas = 0;
        for (let yy = Math.max(0, y - 1); yy <= Math.min(alto - 1, y + 1); yy++) {
          for (let xx = Math.max(0, x - 1); xx <= Math.min(ancho - 1, x + 1); xx++) {
            const v = antes[yy * ancho + xx]!;
            if (v && (yy !== y || xx !== x)) {
              cuenta[v]!++;
              vecinas++;
            }
          }
        }
        if (!vecinas) continue;
        let mayor = 1;
        for (let v = 2; v < cuenta.length; v++) if (cuenta[v]! > cuenta[mayor]!) mayor = v;
        const iguales = cuenta[propio]!;
        const cambiar =
          iguales === 0
            ? cuenta[mayor]! >= MAYORIA ||
              diferencia2000(paleta[propio - 1]!, paleta[mayor - 1]!) < CONTRASTE_LIMPIEZA
            : iguales <= 1 && cuenta[mayor]! >= MAYORIA;
        if (cambiar) rejilla.numeros[y * ancho + x] = mayor;
      }
    }
  }
}

export interface Regiones {
  rejilla: Rejilla;
  colores: Color[];
}

/**
 * `figura` marca lo que se pinta (sin fondo). `lado`: casillas del lado mayor de la figura;
 * `maximo`: colores; `minima`: diferencia CIEDE2000 minima entre ellos.
 */
export function convertirPorRegiones(
  imagen: PixelesRGBA,
  figuraOriginal: Uint8Array,
  lado: number,
  maximo: number,
  minima: number,
): Regiones {
  const { ancho, alto, datos } = imagen;
  const total = ancho * alto;
  const vacia = { rejilla: { ancho: 0, alto: 0, numeros: new Uint8Array() }, colores: [] };
  const figura = quitarPequenas(figuraOriginal, ancho, MOTA);
  let x0 = ancho;
  let x1 = 0;
  let y0 = alto;
  let y1 = 0;
  for (let p = 0; p < total; p++) {
    if (!figura[p]) continue;
    const x = p % ancho;
    const y = (p - x) / ancho;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x + 1);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y + 1);
  }
  if (x1 <= x0) return vacia;
  const casilla = Math.max(x1 - x0, y1 - y0) / lado;
  const W = Math.min(lado, Math.max(1, Math.ceil((x1 - x0) / casilla - 1e-6)));
  const H = Math.min(lado, Math.max(1, Math.ceil((y1 - y0) / casilla - 1e-6)));
  // La cuadricula se centra en la figura: una figura simetrica queda simetrica.
  const gx = x0 - (W * casilla - (x1 - x0)) / 2;
  const gy = y0 - (H * casilla - (y1 - y0)) / 2;

  const lab = new Float32Array(total * 3);
  const conocidos = new Map<number, Lab>();
  for (let p = 0; p < total; p++) {
    if (!figura[p]) continue;
    const a = datos[p * 4 + 3]! / 255;
    const canal = (c: number): number => Math.round(datos[p * 4 + c]! * a + 255 * (1 - a));
    const clave = (canal(0) << 16) | (canal(1) << 8) | canal(2);
    let color = conocidos.get(clave);
    if (!color) conocidos.set(clave, (color = rgbALab(canal(0), canal(1), canal(2))));
    lab.set(color, p * 3);
  }

  const minimo = Math.max(4, Math.floor(casilla * casilla * TAMANO_MINIMO));
  let zonas = segmentar(imagen, figura, casilla * ESCALA_POR_CASILLA, minimo);
  zonas = unirVecinas(zonas, imagen, UNIR_VECINAS);

  // Contornos: tinta oscura y delgada, reducida a su esqueleto.
  const tinta = new Uint8Array(total);
  for (let p = 0; p < total; p++) tinta[p] = figura[p] && lab[p * 3]! < LUZ_TINTA ? 1 : 0;
  const gruesa = abrir(tinta, ancho, alto, Math.max(1, Math.floor(casilla * GROSOR_TINTA)));
  const fina = tinta.map((t, p) => t & (1 - gruesa[p]!));
  const lineas = filtrarManchas(
    fina,
    ancho,
    (pixeles, w, h) => pixeles >= casilla * LARGO_TINTA && Math.max(w, h) > casilla * MANCHA_TINTA,
  );
  const esqueleto = adelgazar(lineas, ancho, alto);
  const hayContorno = esqueleto.includes(1);

  // La tinta de las lineas no es zona: toma la zona clara mas cercana.
  const reemplazado = new Uint8Array(total);
  if (hayContorno) {
    const cercaLinea = dilatar(
      esqueleto,
      ancho,
      alto,
      Math.max(1, Math.floor(casilla * ALCANCE_TINTA)),
    );
    const claros = figura.map((f, p) => f & (1 - tinta[p]!));
    const { cerca } = transformarDistancia(claros, ancho, alto);
    const nuevas = zonas.slice();
    for (let p = 0; p < total; p++) {
      if (!(cercaLinea[p] && tinta[p]) || cerca[p]! < 0) continue;
      nuevas[p] = zonas[cerca[p]!]!;
      reemplazado[p] = 1;
    }
    zonas = nuevas;
  }
  zonas = absorberLineas(zonas, figura, ancho, alto, casilla, reemplazado);

  // Cada casilla: la zona que mas ocupa, si la figura cubre mas de la mitad.
  const regiones = new Int32Array(W * H);
  /** Casillas que sin la tinta de la linea quedarian casi fuera: son contorno, no relleno. */
  const bordeTinta = new Uint8Array(W * H);
  const bolsa = new Int32Array(Math.ceil(casilla + 2) ** 2);
  for (let j = 0; j < H; j++) {
    const ya = Math.max(0, borde(gy + j * casilla));
    const yb = Math.min(alto, borde(gy + (j + 1) * casilla));
    for (let i = 0; i < W; i++) {
      const xa = Math.max(0, borde(gx + i * casilla));
      const xb = Math.min(ancho, borde(gx + (i + 1) * casilla));
      let n = 0;
      let todos = 0;
      let oscuros = 0;
      let movidos = 0;
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          todos++;
          const z = zonas[y * ancho + x]!;
          if (z) bolsa[n++] = z;
          oscuros += tinta[y * ancho + x]!;
          movidos += reemplazado[y * ancho + x]!;
        }
      }
      // A medias con el fondo, una casilla solo entra si es contorno de la silueta.
      const contornoDeSilueta = n * 4 > todos && oscuros * 2 > n;
      if (n * 2 <= todos && !contornoDeSilueta) continue;
      if (n < todos && (n - movidos) * 2 <= todos) {
        bordeTinta[j * W + i] = 1;
        continue;
      }
      const lista = bolsa.subarray(0, n).sort();
      let mejor = lista[0]!;
      let veces = 0;
      for (let a = 0; a < n;) {
        let b = a;
        while (b < n && lista[b] === lista[a]) b++;
        if (b - a > veces) [veces, mejor] = [b - a, lista[a]!];
        a = b;
      }
      regiones[j * W + i] = mejor;
    }
  }

  // Color de cada zona usada: mediana Lab de sus pixeles (resiste los bordes suavizados).
  let cuantas = 0;
  for (const z of zonas) cuantas = Math.max(cuantas, z);
  const casillas = new Int32Array(cuantas + 1);
  for (const r of regiones) casillas[r]!++;
  casillas[0] = 0;
  const usadas = [...casillas.keys()].filter((z) => casillas[z]! > 0);
  if (usadas.length === 0) return vacia;
  const inicio = new Int32Array(cuantas + 2);
  for (let p = 0; p < total; p++) if (zonas[p] && !reemplazado[p]) inicio[zonas[p]! + 1]!++;
  for (let z = 0; z <= cuantas; z++) inicio[z + 1]! += inicio[z]!;
  const pixeles = new Int32Array(inicio[cuantas + 1]!);
  const llenos = inicio.slice();
  for (let p = 0; p < total; p++)
    if (zonas[p] && !reemplazado[p]) pixeles[llenos[zonas[p]!]!++] = p;
  const colorDeZona = usadas.map((z) => {
    if (inicio[z + 1]! > inicio[z]!) return mediana(pixeles, inicio[z]!, inicio[z + 1]!, lab);
    const propios = Int32Array.from(zonas.keys()).filter((p) => zonas[p] === z);
    return mediana(propios, 0, propios.length, lab);
  });
  const labs = colorDeZona.map((color) => crearColor(color).lab);
  const pesoBase = usadas.map((z) => casillas[z]!);
  // El contraste con el resto sube la prioridad: ojos, nariz.
  const sumaPeso = pesoBase.reduce((a, b) => a + b, 0);
  const luzMedia = labs.reduce((s, color, i) => s + color[0] * pesoBase[i]!, 0) / sumaPeso;
  const pesos = labs.map((color, i) => pesoBase[i]! * (1 + Math.abs(color[0] - luzMedia) / 50));
  const k = Math.max(1, maximo - (hayContorno ? 1 : 0));
  const { paleta, asignacion } = elegirPaleta(labs, pesos, k, minima);
  const numeroDeZona = new Int32Array(cuantas + 1);
  usadas.forEach((z, i) => (numeroDeZona[z] = asignacion[i]! + 1));
  const rejilla: Rejilla = {
    ancho: W,
    alto: H,
    numeros: Uint8Array.from(regiones, (r) => numeroDeZona[r]!),
  };
  limpiar(rejilla, paleta);

  if (hayContorno) {
    dibujarContorno(rejilla, paleta, esqueleto, lab, imagen, casilla, gx, gy, minima, bordeTinta);
  }
  return { rejilla, colores: paleta.map((color) => crearColor(color)) };
}

/**
 * Zonas delgadas y largas que no son tinta (contornos de color, brillos en linea): no deben
 * ser un color propio, asi que pasan a la zona vecina mas cercana.
 */
function absorberLineas(
  zonas: Int32Array,
  figura: Uint8Array,
  ancho: number,
  alto: number,
  casilla: number,
  reemplazado: Uint8Array,
): Int32Array {
  const total = ancho * alto;
  const frontera = new Uint8Array(total);
  for (let p = 0; p < total; p++) {
    if (!figura[p]) continue;
    const x = p % ancho;
    const z = zonas[p]!;
    const otro = (q: number): boolean => zonas[q] !== z;
    if (
      x === 0 ||
      x === ancho - 1 ||
      p < ancho ||
      p >= total - ancho ||
      otro(p - 1) ||
      otro(p + 1) ||
      otro(p - ancho) ||
      otro(p + ancho)
    ) {
      frontera[p] = 1;
    }
  }
  const { d2 } = transformarDistancia(frontera, ancho, alto);
  let cuantas = 0;
  for (const z of zonas) cuantas = Math.max(cuantas, z);
  const area = new Int32Array(cuantas + 1);
  const mayor = new Float64Array(cuantas + 1);
  for (let p = 0; p < total; p++) {
    const z = zonas[p]!;
    if (!z || reemplazado[p]) continue;
    area[z]!++;
    mayor[z] = Math.max(mayor[z]!, d2[p]!);
  }
  const linea = new Uint8Array(cuantas + 1);
  let alguna = false;
  for (let z = 1; z <= cuantas; z++) {
    const grosor = 2 * Math.sqrt(mayor[z]!) + 1;
    if (
      area[z]! > 0 &&
      grosor < casilla * ANCHO_LINEA &&
      area[z]! >= LARGO_LINEA * grosor * casilla
    ) {
      linea[z] = 1;
      alguna = true;
    }
  }
  if (!alguna) return zonas;
  const quedan = new Uint8Array(total);
  for (let p = 0; p < total; p++) quedan[p] = zonas[p] && !linea[zonas[p]!] ? 1 : 0;
  if (!quedan.includes(1)) return zonas;
  const { cerca } = transformarDistancia(quedan, ancho, alto);
  return zonas.map((z, p) => (z && linea[z] ? zonas[cerca[p]!]! : z));
}

/** Pinta los contornos como lineas continuas de una casilla con el color de la tinta. */
function dibujarContorno(
  rejilla: Rejilla,
  paleta: Lab[],
  esqueleto: Uint8Array,
  lab: Float32Array,
  { ancho, alto }: PixelesRGBA,
  casilla: number,
  gx: number,
  gy: number,
  minima: number,
  bordeTinta: Uint8Array,
): void {
  const puntos = Int32Array.from(esqueleto.keys()).filter((p) => esqueleto[p]);
  const tinta = crearColor(mediana(puntos, 0, puntos.length, lab)).lab;
  let numero = 0;
  let menor = Infinity;
  paleta.forEach((color, j) => {
    const d = diferencia2000(tinta, color);
    const parecido = d < MISMA_TINTA || diferencia2000(tinta, color, PESO_LUZ) < minima;
    if (parecido && d < menor) [menor, numero] = [d, j + 1];
  });
  if (!numero) numero = paleta.push(tinta);

  const trazo = dilatar(esqueleto, ancho, alto, Math.max(1, Math.floor(casilla * TRAZO)));
  const { ancho: W, alto: H } = rejilla;
  const cubiertas = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    const ya = Math.max(0, borde(gy + j * casilla));
    const yb = Math.min(alto, borde(gy + (j + 1) * casilla));
    for (let i = 0; i < W; i++) {
      const xa = Math.max(0, borde(gx + i * casilla));
      const xb = Math.min(ancho, borde(gx + (i + 1) * casilla));
      let dentro = 0;
      let todos = 0;
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          todos++;
          dentro += trazo[y * ancho + x]!;
        }
      }
      const cubierta = todos > 0 && dentro / todos > COBERTURA;
      cubiertas[j * W + i] = cubierta || bordeTinta[j * W + i] ? 1 : 0;
    }
  }
  const linea = adelgazar(cubiertas, W, H, bordeTinta);
  for (let c = 0; c < linea.length; c++) {
    if (linea[c] && (rejilla.numeros[c] || bordeTinta[c])) rejilla.numeros[c] = numero;
  }
}
