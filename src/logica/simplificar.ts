import { crearColor, type Color } from './agrupar';
import { diferencia } from './lab';
import { ALTO_CONTRASTE } from './muestrear';
import { buscarZonas, contarCasillas, vecinos, type Rejilla } from './rejilla';

/** Colores mas parecidos que esto solo se conservan si hacen falta para el minimo del nivel. */
const PARECIDOS = 14;
/** Mas parecidos que esto, un nino no los distingue: se unen siempre. */
const IGUALES = 10;
const PASO_TONO = 12;
const CASILLAS_POR_TONO = 3;
/** Un contorno casi negro partido en grises se ve sucio: se deja para el final. */
const LUZ_OSCURA = 25;

/** Une colores en `rejilla` hasta que se distingan y no pasen del maximo. */
export function fusionarColores(
  rejilla: Rejilla,
  colores: readonly Color[],
  minimo: number,
  maximo: number,
): void {
  const cuenta = contarCasillas(rejilla.numeros, colores.length);
  for (;;) {
    const usados = colores.map((_, i) => i + 1).filter((numero) => cuenta[numero]! > 0);
    let cercanos = { a: 0, b: 0, distancia: Infinity };
    let barato = { a: 0, b: 0, costo: Infinity };
    usados.forEach((a, i) => {
      for (const b of usados.slice(i + 1)) {
        const distancia = diferencia(colores[a - 1]!.lab, colores[b - 1]!.lab);
        const na = cuenta[a]!;
        const nb = cuenta[b]!;
        const costo = (distancia ** 2 * na * nb) / (na + nb);
        if (distancia < cercanos.distancia) cercanos = { a, b, distancia };
        if (costo < barato.costo) barato = { a, b, costo };
      }
    });
    const limite = usados.length > minimo ? PARECIDOS : IGUALES;
    const seConfunden = cercanos.distancia < limite;
    if (!seConfunden && usados.length <= maximo) return;
    const { a, b } = seConfunden ? cercanos : barato;
    const [queda, sale] = cuenta[a]! >= cuenta[b]! ? [a, b] : [b, a];
    rejilla.numeros.forEach((numero, i) => {
      if (numero === sale) rejilla.numeros[i] = queda;
    });
    cuenta[queda]! += cuenta[sale]!;
    cuenta[sale] = 0;
  }
}

/** Absorbe zonas diminutas en la vecina mas parecida, salvo los detalles de alto contraste. */
export function limpiarZonas(
  rejilla: Rejilla,
  colores: readonly Color[],
  diminuta: number,
  protegidas: ReadonlySet<number>,
  pixelArt: boolean,
): void {
  const zonas = buscarZonas(rejilla)
    .filter((zona) => zona.length <= diminuta)
    .sort((a, b) => a.length - b.length);
  for (const zona of zonas) {
    if (zona.some((indice) => protegidas.has(indice))) continue;
    const { lab } = colores[rejilla.numeros[zona[0]!]! - 1]!;
    const alrededor = zona
      .flatMap((indice) => vecinos(rejilla, indice))
      .filter((indice) => !zona.includes(indice))
      .map((indice) => rejilla.numeros[indice]!);
    const opciones = alrededor.filter((numero) => numero !== 0);
    const distancia = (numero: number): number => diferencia(lab, colores[numero - 1]!.lab);
    const destino = [...opciones].sort((a, b) => distancia(a) - distancia(b))[0];
    if (destino === undefined) {
      // Una mota fuera de la figura; en pixel art si puede ser intencional.
      if (!pixelArt) for (const indice of zona) rejilla.numeros[indice] = 0;
      continue;
    }
    // Junto al borde, el contraste suele ser un trozo de contorno y no un ojo.
    const interior = opciones.length === alrededor.length;
    if ((interior || pixelArt) && distancia(destino) >= ALTO_CONTRASTE) continue;
    for (const indice of zona) rejilla.numeros[indice] = destino;
  }
}

function buscarTono({ lab: [l, a, b] }: Color, ocupados: readonly Color[]): Color | null {
  for (let salto = PASO_TONO; salto < 100; salto += PASO_TONO) {
    for (const luz of [l - salto, l + salto]) {
      if (luz < 20 || luz > 90) continue;
      const viveza = luz < l ? luz / l : (100 - luz) / (100 - l);
      const tono = crearColor([luz, a * viveza, b * viveza]);
      if (ocupados.every((otro) => diferencia(otro.lab, tono.lab) >= IGUALES)) return tono;
    }
  }
  return null;
}

/** De 0 en el lado iluminado de su color (arriba a la izquierda) a 1 en el de sombra. */
function medirSombra({ ancho, alto, numeros }: Rejilla, indice: number): number {
  const contar = (paso: 1 | -1): number => {
    let x = indice % ancho;
    let y = Math.floor(indice / ancho);
    let casillas = 0;
    while (
      x >= 0 &&
      y >= 0 &&
      x < ancho &&
      y < alto &&
      numeros[y * ancho + x] === numeros[indice]
    ) {
      x += paso;
      y += paso;
      casillas++;
    }
    return casillas;
  };
  const haciaLuz = contar(-1);
  return haciaLuz / (haciaLuz + contar(1));
}

/**
 * Agrega luz y sombra a los colores con mas casillas hasta llegar al minimo del nivel.
 * Devuelve la paleta ampliada, o null si no alcanza.
 */
export function separarTonos(
  rejilla: Rejilla,
  colores: readonly Color[],
  minimo: number,
): Color[] | null {
  const cuenta = contarCasillas(rejilla.numeros, colores.length);
  const usados = colores.map((_, i) => i + 1).filter((numero) => cuenta[numero]! > 0);
  const paleta = [...colores];
  const ocupados = usados.map((numero) => colores[numero - 1]!);
  const tonos = new Map(usados.map((numero) => [numero, [numero]]));
  const agotados = new Set<number>();
  while (ocupados.length < minimo) {
    const trasSumar = (numero: number): number => tonos.get(numero)!.length + 1;
    // El cuadrado reparte los tonos entre varios colores en vez de cargarlos todos al mayor.
    const parte = (numero: number): number =>
      (cuenta[numero]! / trasSumar(numero) ** 2) *
      (colores[numero - 1]!.lab[0] < LUZ_OSCURA ? 0.01 : 1);
    const elegido = usados
      .filter(
        (numero) =>
          !agotados.has(numero) && cuenta[numero]! >= CASILLAS_POR_TONO * trasSumar(numero),
      )
      .sort((a, b) => parte(b) - parte(a))[0];
    if (elegido === undefined) return null;
    const tono = buscarTono(colores[elegido - 1]!, ocupados);
    if (tono) {
      ocupados.push(tono);
      tonos.get(elegido)!.push(paleta.push(tono));
    } else {
      agotados.add(elegido);
    }
  }

  const original = { ...rejilla, numeros: rejilla.numeros.slice() };
  for (const [numero, lista] of tonos) {
    if (lista.length === 1) continue;
    lista.sort((a, b) => paleta[b - 1]!.lab[0] - paleta[a - 1]!.lab[0]);
    const casillas: { indice: number; sombra: number; diagonal: number }[] = [];
    original.numeros.forEach((propio, indice) => {
      if (propio !== numero) return;
      const diagonal = (indice % rejilla.ancho) + Math.floor(indice / rejilla.ancho);
      casillas.push({ indice, sombra: medirSombra(original, indice), diagonal });
    });
    casillas.sort((a, b) => a.sombra - b.sombra || a.diagonal - b.diagonal || a.indice - b.indice);
    // El color original ocupa el doble que cada tono agregado.
    const reparto = lista.flatMap((tono) => (tono === numero ? [tono, tono] : [tono]));
    casillas.forEach(({ indice }, i) => {
      rejilla.numeros[indice] = reparto[Math.floor((i * reparto.length) / casillas.length)]!;
    });
  }
  return paleta;
}
