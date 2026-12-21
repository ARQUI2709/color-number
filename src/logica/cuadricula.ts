import { SIN_COLOR, type Color } from './agrupar';
import { diferencia } from './lab';
import { recorrerManchas } from './manchas';
import type { Trama } from './pixelArt';

/** Donde cae la cuadricula sobre la imagen; `paso` es el lado de la casilla en pixeles. */
export interface Cuadricula {
  x: number;
  y: number;
  paso: number;
  ancho: number;
  alto: number;
  /** Cada casilla corresponde a puntos completos del pixel art. */
  exacta: boolean;
}

export interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Lados {
  minimo: number;
  maximo: number;
}

/** Limites de la figura sin contar motas sueltas; null si no hay figura. */
export function buscarLimites(figura: Uint8Array, ancho: number, alto: number): Caja | null {
  const columnas = new Float64Array(ancho);
  const filas = new Float64Array(alto);
  for (let i = 0; i < figura.length; i++) {
    if (!figura[i]) continue;
    columnas[i % ancho]!++;
    filas[Math.floor(i / ancho)]!++;
  }
  const extremos = (cuenta: Float64Array, lado: number): [number, number] => {
    const minimo = Math.max(1, lado * 0.004);
    let desde = 0;
    let hasta = cuenta.length;
    while (desde < hasta && cuenta[desde]! < minimo) desde++;
    while (hasta > desde && cuenta[hasta - 1]! < minimo) hasta--;
    return [desde, hasta];
  };
  const [x0, x1] = extremos(columnas, alto);
  const [y0, y1] = extremos(filas, ancho);
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** Cuadricula que respeta los puntos del pixel art; null si no caben en el nivel. */
export function ajustarATrama(
  { x0, y0, x1, y1 }: Caja,
  trama: Trama,
  lados: Lados,
): Cuadricula | null {
  const { paso, faseX, faseY } = trama;
  const puntos = (desde: number, hasta: number, fase: number): [number, number] => {
    const primero = Math.floor((desde - fase) / paso + 0.3);
    return [primero, Math.max(1, Math.ceil((hasta - fase) / paso - 0.3) - primero)];
  };
  const [px, ancho] = puntos(x0, x1, faseX);
  const [py, alto] = puntos(y0, y1, faseY);
  const lado = Math.max(ancho, alto);
  // Un punto pequeno se repite en varias casillas y muchos puntos se juntan en una,
  // siempre en numeros enteros para no deformar.
  const repetir = Math.min(Math.ceil(lados.minimo / lado), Math.floor(lados.maximo / lado));
  const juntar = Math.ceil(lado / lados.maximo);
  const factor = Math.max(1, repetir) / juntar;
  if (juntar > 1 && Math.ceil(lado / juntar) < lados.minimo) return null;
  return {
    x: px * paso + faseX,
    y: py * paso + faseY,
    paso: paso / factor,
    ancho: Math.ceil(ancho * factor),
    alto: Math.ceil(alto * factor),
    exacta: true,
  };
}

const SIMETRIA_MINIMA = 0.7;
const SIMETRIA_CLARA = 0.9;
/** Ventaja de una cuadricula centrada en el eje cuando la simetria es parcial. */
const VENTAJA_EJE = 0.95;
/** Un degradado o una mancha cambian el color de un lado, pero no la forma. */
const IGUAL_SILUETA = 0.75;
const PUNTOS_SIMETRIA = 160;

export interface Eje {
  x: number;
  /** La figura completa es simetrica, no solo una parte. */
  exacto: boolean;
}

/** Columna (en pixeles) alrededor de la cual la figura es simetrica, o null. */
export function buscarEje(etiquetas: Uint8Array, anchoImagen: number, caja: Caja): Eje | null {
  const { x0, y0, x1, y1 } = caja;
  const salto = Math.max(1, Math.max(x1 - x0, y1 - y0) / PUNTOS_SIMETRIA);
  const medir = (eje: number): number => {
    let iguales = 0;
    let total = 0;
    for (let y = y0 + salto / 2; y < y1; y += salto) {
      const fila = Math.floor(y) * anchoImagen;
      for (let d = salto / 2; eje - d >= x0 || eje + d < x1; d += salto) {
        const izquierda = Math.floor(eje - d);
        const derecha = Math.floor(eje + d);
        const a = izquierda >= x0 ? etiquetas[fila + izquierda]! : SIN_COLOR;
        const b = derecha < x1 ? etiquetas[fila + derecha]! : SIN_COLOR;
        if (a === SIN_COLOR && b === SIN_COLOR) continue;
        total++;
        if (a === b) iguales++;
        else if (a !== SIN_COLOR && b !== SIN_COLOR) iguales += IGUAL_SILUETA;
      }
    }
    return total === 0 ? 0 : iguales / total;
  };
  const centro = (x0 + x1) / 2;
  const alcance = (x1 - x0) * 0.15;
  let mejor = { eje: centro, puntaje: medir(centro) };
  const probar = (desde: number, hasta: number, cada: number): void => {
    for (let eje = desde; eje <= hasta; eje += cada) {
      const puntaje = medir(eje);
      if (puntaje > mejor.puntaje) mejor = { eje, puntaje };
    }
  };
  probar(centro - alcance, centro + alcance, salto * 2);
  probar(mejor.eje - salto * 2, mejor.eje + salto * 2, 0.5);
  return mejor.puntaje >= SIMETRIA_MINIMA
    ? { x: mejor.eje, exacto: mejor.puntaje >= SIMETRIA_CLARA }
    : null;
}

const MUESTRAS = 5;
const FASES = [0, 0.25, 0.5, 0.75];
/** Lo que cuesta pintar una casilla vacia o dejar vacia una con color. */
const COSTO_SILUETA = 60;
/** Tamanos por debajo del maximo que se prueban, como parte de este. */
const REDUCCION = 0.1;
const AMPLIACION = 0.13;

/**
 * Prueba varios tamanos y posiciones y se queda con la cuadricula que menos cambia la imagen.
 * Sin contorno, las puntas que no alcanzan a pintarse no cuentan para el maximo del nivel.
 * Las partes pequenas pesan mas por pixel: un ojo mal partido cuesta tanto como un borde largo.
 */
export function elegirCuadricula(
  relleno: Uint8Array,
  anchoImagen: number,
  { x0, y0, x1, y1 }: Caja,
  lados: Lados,
  colores: readonly Color[],
  eje: Eje | null,
  conContorno: boolean,
): Cuadricula {
  const vacio = colores.length;
  const clases = vacio + 1;
  const costos = new Float32Array(clases * clases);
  for (let a = 0; a < clases; a++) {
    for (let b = 0; b < clases; b++) {
      if (a === b) continue;
      costos[a * clases + b] =
        a === vacio || b === vacio
          ? COSTO_SILUETA
          : Math.min(COSTO_SILUETA, diferencia(colores[a]!.lab, colores[b]!.lab));
    }
  }

  const largo = Math.max(x1 - x0, y1 - y0);
  const salto = Math.max(1, largo / (lados.maximo * MUESTRAS));
  const areas = medirAreas(relleno, anchoImagen);
  const altoImagen = relleno.length / anchoImagen;
  const margen = largo / lados.maximo;
  const xs = Array.from(
    { length: Math.ceil((x1 - x0 + 2 * margen) / salto) },
    (_, i) => x0 - margen + i * salto,
  );
  const ys = Array.from(
    { length: Math.ceil((y1 - y0 + 2 * margen) / salto) },
    (_, i) => y0 - margen + i * salto,
  );
  const clasesPunto = new Uint8Array(xs.length * ys.length).fill(vacio);
  const pesos = new Float32Array(clasesPunto.length).fill(0.2);
  ys.forEach((y, fila) => {
    const py = Math.floor(y);
    if (py < 0 || py >= altoImagen) return;
    xs.forEach((x, columna) => {
      const px = Math.floor(x);
      if (px < 0 || px >= anchoImagen) return;
      const etiqueta = relleno[py * anchoImagen + px]!;
      if (etiqueta === SIN_COLOR) return;
      const casillas = areas[py * anchoImagen + px]! / (largo / lados.maximo) ** 2;
      const punto = fila * xs.length + columna;
      clasesPunto[punto] = etiqueta;
      pesos[punto] = casillas < 0.3 ? 0.3 : Math.max(0.2, 1 / Math.sqrt(Math.max(1, casillas)));
    });
  });

  let votos = new Uint16Array(0);
  let danos = new Float32Array(0);
  const medir = ({ x, y, paso, ancho, alto }: Cuadricula): number => {
    const tamano = (ancho * alto + 1) * clases;
    if (votos.length < tamano) {
      votos = new Uint16Array(tamano);
      danos = new Float32Array(tamano);
    }
    votos.fill(0);
    danos.fill(0);
    const columnas = xs.map((px) => Math.floor((px - x) / paso));
    let punto = 0;
    for (const py of ys) {
      const fila = Math.floor((py - y) / paso);
      const filaDentro = fila >= 0 && fila < alto;
      for (const columna of columnas) {
        const dentro = filaDentro && columna >= 0 && columna < ancho;
        const casilla = dentro ? fila * ancho + columna : ancho * alto;
        const celda = casilla * clases + clasesPunto[punto]!;
        votos[celda]!++;
        danos[celda]! += pesos[punto]!;
        punto++;
      }
    }
    let total = 0;
    let [x0, y0, x1, y1] = [ancho, alto, -1, -1];
    for (let casilla = 0; casilla <= ancho * alto; casilla++) {
      const base = casilla * clases;
      let ganador = vacio;
      if (casilla < ancho * alto) {
        for (let c = 0; c < clases; c++) if (votos[base + c]! > votos[base + ganador]!) ganador = c;
        if (ganador !== vacio) {
          const columna = casilla % ancho;
          const fila = (casilla - columna) / ancho;
          x0 = Math.min(x0, columna);
          x1 = Math.max(x1, columna);
          y0 = Math.min(y0, fila);
          y1 = Math.max(y1, fila);
        }
      }
      for (let c = 0; c < clases; c++) {
        if (danos[base + c]! > 0) total += danos[base + c]! * costos[ganador * clases + c]!;
      }
    }
    const lado = conContorno ? Math.max(ancho, alto) : Math.max(x1 - x0, y1 - y0) + 1;
    return lado > lados.maximo ? Infinity : total;
  };

  let mejor: Cuadricula = {
    x: x0,
    y: y0,
    paso: (x1 - x0) / lados.minimo,
    ancho: 1,
    alto: 1,
    exacta: false,
  };
  let menor = Infinity;
  const probar = (cuadricula: Cuadricula, ventaja = 1): void => {
    const dano = medir(cuadricula) * ventaja;
    if (dano < menor) {
      menor = dano;
      mejor = cuadricula;
    }
  };
  /** Inicio y cantidad de casillas de un lado que empieza `fase` casillas antes de la figura. */
  const cubrir = (desde: number, hasta: number, paso: number, fase: number): [number, number] => {
    const inicio = desde - fase * paso;
    return [inicio, Math.max(1, Math.ceil((hasta - inicio) / paso - 0.25))];
  };
  const minimo = Math.max(lados.minimo, Math.round(lados.maximo * (1 - REDUCCION)));
  const mayor = conContorno ? lados.maximo : Math.round(lados.maximo * (1 + AMPLIACION));
  for (let lado = mayor; lado >= minimo; lado--) {
    const paso = largo / lado;
    for (const faseY of FASES) {
      const [y, alto] = cubrir(y0, y1, paso, faseY);
      if (!eje?.exacto) {
        for (const faseX of FASES) {
          const [x, ancho] = cubrir(x0, x1, paso, faseX);
          probar({ x, y, paso, ancho, alto, exacta: false });
        }
      }
      if (!eje) continue;
      // El eje cae entre dos casillas o en la mitad de una: los dos lados salen iguales.
      const medias = Math.ceil((2 * Math.max(eje.x - x0, x1 - eje.x)) / paso - 0.5);
      for (const ancho of [medias, medias + 1]) {
        const x = eje.x - (ancho * paso) / 2;
        probar({ x, y, paso, ancho, alto, exacta: false }, VENTAJA_EJE);
      }
    }
  }
  return mejor;
}

/** Pixeles de la mancha de color a la que pertenece cada pixel. */
function medirAreas(etiquetas: Uint8Array, ancho: number): Float32Array {
  const areas = new Float32Array(etiquetas.length);
  recorrerManchas(etiquetas, ancho, (cola, fin) => {
    for (let k = 0; k < fin; k++) areas[cola[k]!] = fin;
  });
  return areas;
}
