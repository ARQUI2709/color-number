import { crearColor, type Color } from './agrupar';
import { diferencia } from './lab';
import { buscarZonas, contarCasillas, vecinos, type Rejilla } from './rejilla';
import { IGUALES } from './simplificar';

/** Diferencia de luz entre un tono y el siguiente. */
const PASO_LUZ = 11;
/** Sin viveza no hay matiz que conservar: un blanco se sombrea hacia el azul. */
const NEUTRO = 6;
const VIVEZA_NEUTRO = 9;
const MATIZ_NEUTRO = (260 * Math.PI) / 180;
/** Los amarillos oscuros se ven verdosos: su sombra gira hacia el naranja. */
const GIRO_CALIDO = (9 * Math.PI) / 180;
const LUZ_MINIMA = 18;
const LUZ_MAXIMA = 95;
const CASILLAS_POR_TONO = 3;
const TONO_MINIMO = 2;
/** Parte de la zona que cubre cada franja, medida en su lado menor. */
const FRANJA = 0.07;
const PARTE_REAL = 0.35;
/** Sin este resto el color de la imagen desapareceria bajo sus propios tonos. */
const PARTE_REAL_MINIMA = 0.1;

/** `nivel` negativo es sombra y positivo es luz. */
function crearTono({ lab: [l, a, b] }: Color, nivel: number): Color | null {
  const viveza = Math.hypot(a, b);
  const luz = l + nivel * PASO_LUZ;
  if (luz < LUZ_MINIMA || luz > LUZ_MAXIMA) return null;
  let matiz = Math.atan2(b, a);
  let nueva = viveza;
  if (nivel > 0) {
    nueva *= Math.sqrt((100 - luz) / (100 - l));
  } else if (viveza < NEUTRO) {
    matiz = MATIZ_NEUTRO;
    nueva = VIVEZA_NEUTRO - 3 * nivel;
  } else {
    // Un tono palido solo oscurecido se ve gris; con mas viveza se ve como sombra del color.
    nueva += -nivel * Math.max(0, (l - 60) / 4);
    const grados = (matiz * 180) / Math.PI;
    if (grados > 55 && grados < 110) matiz += nivel * GIRO_CALIDO;
  }
  return crearColor([luz, nueva * Math.cos(matiz), nueva * Math.sin(matiz)]);
}

/** La zona y lo que encierra: un ojo dentro de la cara no debe tener sombra alrededor. */
function llenarHuecos({ ancho, alto, numeros }: Rejilla, zona: readonly number[]): Uint8Array {
  const dentro = new Uint8Array(numeros.length).fill(1);
  const propia = new Set(zona);
  const pendientes: number[] = [];
  const vaciar = (i: number): void => {
    if (!dentro[i] || propia.has(i)) return;
    dentro[i] = 0;
    pendientes.push(i);
  };
  for (let i = 0; i < numeros.length; i++) {
    const x = i % ancho;
    if (x === 0 || x === ancho - 1 || i < ancho || i >= ancho * (alto - 1)) vaciar(i);
  }
  while (pendientes.length > 0) {
    for (const v of vecinos({ ancho, alto, numeros }, pendientes.pop()!)) vaciar(v);
  }
  return dentro;
}

/** Casillas de la zona a menos de `grosor` del borde de abajo a la derecha (o al reves). */
function buscarFranja(
  { ancho, alto }: Rejilla,
  zona: readonly number[],
  dentro: Uint8Array,
  grosor: number,
  sentido: 1 | -1,
): number[] {
  return zona.filter((i) => {
    const x = (i % ancho) + sentido * grosor;
    const y = Math.floor(i / ancho) + sentido * grosor;
    return x < 0 || y < 0 || x >= ancho || y >= alto || !dentro[y * ancho + x];
  });
}

/**
 * Agrega franjas de luz y de sombra a las partes mas grandes hasta llegar al minimo del nivel.
 * Modifica la rejilla y devuelve la paleta ampliada, o null si no alcanza. `estricto` deja sin
 * tocar las partes angostas.
 */
export function separarTonos(
  rejilla: Rejilla,
  colores: readonly Color[],
  minimo: number,
  estricto: boolean,
): Color[] | null {
  const original = rejilla.numeros.slice();
  /** Tonos que no alcanzaron a verse: su franja quedo tapada por otra. */
  const ocultos = new Set<string>();
  for (;;) {
    rejilla.numeros.set(original);
    const intento = agregarTonos(rejilla, colores, minimo, ocultos, estricto);
    if (!intento) return null;
    const cuenta = contarCasillas(rejilla.numeros, intento.paleta.length);
    const perdidos = intento.tonos.filter(({ numero }) => cuenta[numero]! < TONO_MINIMO);
    if (perdidos.length === 0) return intento.paleta;
    for (const { base, nivel } of perdidos) ocultos.add(`${base}:${nivel}`);
  }
}

interface Tono {
  base: number;
  nivel: number;
  numero: number;
}

function agregarTonos(
  rejilla: Rejilla,
  colores: readonly Color[],
  minimo: number,
  ocultos: ReadonlySet<string>,
  estricto: boolean,
): { paleta: Color[]; tonos: Tono[] } | null {
  const cuenta = contarCasillas(rejilla.numeros, colores.length);
  // Solo cuentan las casillas rodeadas de su color: un contorno no se sombrea.
  const internas = colores.map(() => 0);
  internas.push(0);
  rejilla.numeros.forEach((numero, i) => {
    const alrededor = vecinos(rejilla, i);
    if (alrededor.every((v) => rejilla.numeros[v] === numero)) internas[numero]!++;
  });
  const usados = colores.map((_, i) => i + 1).filter((numero) => cuenta[numero]! > 0);
  const paleta = [...colores];
  const ocupados = usados.map((numero) => colores[numero - 1]!);
  const niveles = new Map<number, Tono[]>();
  const agotados = new Set<number>();
  /** Primero la sombra, luego la luz y despues sombras y luces mas fuertes. */
  const ORDEN = [-1, 1, -2, 2, -3, 3, -4, 4];
  let nivelMaximo = 2;

  while (ocupados.length < minimo) {
    const puntaje = (numero: number): number => {
      const [l, a, b] = colores[numero - 1]!.lab;
      const veces = (niveles.get(numero)?.length ?? 0) + 2;
      return (
        (Math.sqrt(internas[numero]! + 0.5) / veces ** 3) *
        (l < 30 ? 0.05 : 1) *
        (Math.hypot(a, b) < NEUTRO ? 0.3 : 1)
      );
    };
    const elegido = usados
      .filter(
        (numero) =>
          !agotados.has(numero) &&
          cuenta[numero]! >= CASILLAS_POR_TONO * ((niveles.get(numero)?.length ?? 0) + 2),
      )
      .sort((a, b) => puntaje(b) - puntaje(a))[0];
    if (elegido === undefined) {
      if (nivelMaximo === 4) return null;
      nivelMaximo++;
      agotados.clear();
      continue;
    }
    const suyos = niveles.get(elegido) ?? [];
    const probados = suyos.map(({ nivel }) => nivel);
    let agregado = false;
    for (const nivel of ORDEN) {
      if (
        Math.abs(nivel) > nivelMaximo ||
        probados.includes(nivel) ||
        ocultos.has(`${elegido}:${nivel}`)
      )
        continue;
      const tono = crearTono(colores[elegido - 1]!, nivel);
      if (!tono || ocupados.some((otro) => diferencia(otro.lab, tono.lab) < IGUALES)) continue;
      suyos.push({ base: elegido, nivel, numero: paleta.push(tono) });
      niveles.set(elegido, suyos);
      ocupados.push(tono);
      agregado = true;
      break;
    }
    if (!agregado) agotados.add(elegido);
  }

  const zonas = buscarZonas(rejilla).sort((a, b) => b.length - a.length);
  for (const [numero, suyos] of niveles) {
    const propias = zonas.filter((zona) => rejilla.numeros[zona[0]!] === numero);
    propias.forEach((zona) => {
      if (zona.length < Math.min(propias[0]!.length * 0.5, CASILLAS_POR_TONO * 4)) return;
      sombrearZona(rejilla, zona, suyos, estricto);
    });
  }
  return { paleta, tonos: [...niveles.values()].flat() };
}

function sombrearZona(
  rejilla: Rejilla,
  zona: readonly number[],
  tonos: readonly Tono[],
  estricto: boolean,
): void {
  const dentro = llenarHuecos(rejilla, zona);
  const columnas = zona.map((i) => i % rejilla.ancho);
  const filas = zona.map((i) => Math.floor(i / rejilla.ancho));
  const lado = Math.min(
    Math.max(...columnas) - Math.min(...columnas),
    Math.max(...filas) - Math.min(...filas),
  );
  const grosor = Math.max(1, Math.round((lado + 1) * FRANJA));
  const antes = new Map(zona.map((i) => [i, rejilla.numeros[i]!]));
  for (const sentido of [-1, 1] as const) {
    const lista = tonos
      .filter(({ nivel }) => Math.sign(nivel) === -sentido)
      .sort((a, b) => Math.abs(a.nivel) - Math.abs(b.nivel));
    const ancho = lista.length > 1 ? 1 : grosor;
    lista.forEach(({ numero }, i) => {
      for (const indice of buscarFranja(
        rejilla,
        zona,
        dentro,
        ancho * (lista.length - i),
        sentido,
      )) {
        rejilla.numeros[indice] = numero;
      }
    });
  }
  // En una parte angosta la franja la cubriria toda: ahi es mejor el color real.
  const libres = zona.filter((i) => rejilla.numeros[i] === antes.get(i)).length;
  if (libres < zona.length * (estricto ? PARTE_REAL : PARTE_REAL_MINIMA)) {
    for (const [i, numero] of antes) rejilla.numeros[i] = numero;
  }
}
