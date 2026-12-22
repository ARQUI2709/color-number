import { describe, expect, it } from 'vitest';
import {
  convertirImagen,
  type OpcionesConversion,
  type PixelesRGBA,
} from '../src/logica/convertir';
import { COLORES_POR_NIVEL, type Dificultad } from '../src/logica/dibujo';
import { buscarOpacos } from '../src/logica/fondo';
import { medirLisos, reducir, suavizarFoto } from '../src/logica/suavizar';
import { suavizarMayoria } from '../src/logica/simplificar';
import { crearColor } from '../src/logica/agrupar';
import { buscarZonas, type Rejilla } from '../src/logica/rejilla';
import { rgbALab } from '../src/logica/lab';

const NIVELES: Dificultad[] = ['facil', 'medio', 'dificil'];

function opciones(extra: Partial<OpcionesConversion> = {}): OpcionesConversion {
  return {
    id: 'prueba',
    titulo: 'Prueba',
    tema: 'varios',
    dificultad: 'facil',
    credito: { autor: '', licencia: '', url: '' },
    ...extra,
  };
}

function crearImagen(
  ancho: number,
  alto: number,
  color: (x: number, y: number) => readonly number[],
): PixelesRGBA {
  const datos = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) datos.set(color(x, y), (y * ancho + x) * 4);
  }
  return { ancho, alto, datos };
}

/** Numeros pseudoaleatorios repetibles (mulberry32). */
function crearAzar(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const circulo = (x: number, y: number, cx: number, cy: number, r: number): boolean =>
  Math.hypot(x - cx, y - cy) < r;

/** Gato de caricatura: colores lisos con contorno negro, en coordenadas de 0 a 1. */
function gato(x: number, y: number): number[] | null {
  if (circulo(x, y, 0.4, 0.4, 0.03) || circulo(x, y, 0.6, 0.4, 0.03)) return [20, 20, 20, 255];
  if (circulo(x, y, 0.5, 0.52, 0.04)) return [230, 120, 150, 255];
  if (circulo(x, y, 0.5, 0.48, 0.25)) return [240, 150, 50, 255];
  if (circulo(x, y, 0.5, 0.48, 0.27)) return [20, 20, 20, 255];
  const oreja = (cx: number): boolean => Math.abs(x - cx) < (y - 0.12) * 0.6 && y < 0.32;
  if (oreja(0.33) || oreja(0.67)) return [240, 150, 50, 255];
  if (y > 0.74 && y < 0.92 && x > 0.32 && x < 0.68) return [110, 180, 90, 255];
  return null;
}

/** Colores lisos y bien distintos: alcanzan para el minimo de todos los niveles. */
const RUEDA = [
  [230, 40, 40],
  [250, 140, 30],
  [250, 220, 40],
  [140, 200, 50],
  [30, 140, 60],
  [40, 200, 190],
  [40, 120, 220],
  [30, 50, 140],
  [140, 70, 200],
  [230, 100, 180],
  [130, 80, 40],
  [250, 200, 160],
  [150, 150, 150],
  [255, 255, 255],
];

/** Rueda de 14 gajos de colores con contorno negro, sobre blanco. */
function rueda(x: number, y: number): number[] | null {
  const radio = Math.hypot(x - 0.5, y - 0.5);
  if (radio > 0.46) return null;
  if (radio > 0.43) return [20, 20, 20, 255];
  const gajo = Math.floor(((Math.atan2(y - 0.5, x - 0.5) + Math.PI) / (2 * Math.PI)) * 14) % 14;
  return [...RUEDA[gajo]!, 255];
}

const CARICATURAS: [string, PixelesRGBA][] = [
  [
    'gato en blanco',
    crearImagen(360, 360, (x, y) => gato(x / 360, y / 360) ?? [255, 255, 255, 255]),
  ],
  [
    'rueda de colores',
    crearImagen(400, 400, (x, y) => rueda(x / 400, y / 400) ?? [255, 255, 255, 255]),
  ],
  [
    'gato con cielo y pasto',
    crearImagen(400, 300, (x, y) => {
      const color = gato((x - 50) / 300, y / 300);
      if (color) return color;
      return y > 250 ? [90, 170, 60, 255] : [140 + y / 5, 190 + y / 10, 250, 255];
    }),
  ],
];

/**
 * Foto sintetica: formas suaves con luz que cambia y ruido fuerte en cada pixel, como el pelo
 * o el grano de una camara. Casi ningun pixel es igual a sus vecinos.
 */
function foto(ancho: number, alto: number, semilla = 7): PixelesRGBA {
  const azar = crearAzar(semilla);
  return crearImagen(ancho, alto, (x, y) => {
    const u = x / ancho;
    const v = y / alto;
    const luz = 0.75 + 0.25 * Math.sin(u * 5 + v * 3);
    let base: number[];
    if (circulo(u, v, 0.5, 0.5, 0.28)) base = [200, 120, 60];
    else if (circulo(u, v, 0.2, 0.25, 0.12)) base = [60, 90, 170];
    else if (v > 0.75) base = [80, 130, 60];
    else base = [170, 190, 210];
    return [...base.map((c) => c * luz + (azar() - 0.5) * 70), 255];
  });
}

/** Huella corta del dibujo, para comparar contra la salida del convertidor anterior. */
function huella({ dibujo }: ReturnType<typeof convertirImagen>): string {
  const texto = JSON.stringify([dibujo.ancho, dibujo.alto, dibujo.paleta, dibujo.filas]);
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

describe('detectar fotos', () => {
  it('una caricatura es casi toda plana y una foto casi nada', () => {
    for (const [, imagen] of CARICATURAS) {
      expect(medirLisos(imagen, buscarOpacos(imagen))).toBeGreaterThan(0.5);
    }
    const ruidosa = foto(300, 240);
    expect(medirLisos(ruidosa, buscarOpacos(ruidosa))).toBeLessThan(0.1);
  });

  it('un mosaico de cuadros lisos no es foto: los bordes limpios cuentan como lisos', () => {
    const mosaico = crearImagen(320, 320, (x, y) =>
      (Math.floor(x / 20) + Math.floor(y / 20)) % 2 ? [200, 30, 30, 255] : [30, 30, 200, 255],
    );
    expect(medirLisos(mosaico, buscarOpacos(mosaico))).toBeGreaterThan(0.9);
  });

  it('una imagen transparente no cuenta como foto', () => {
    const vacia = crearImagen(20, 20, () => [0, 0, 0, 0]);
    expect(medirLisos(vacia, buscarOpacos(vacia))).toBe(1);
  });

  it('una imagen diminuta no falla', () => {
    const punto = crearImagen(2, 2, () => [10, 200, 30, 255]);
    expect(medirLisos(punto, buscarOpacos(punto))).toBe(1);
  });
});

describe('las caricaturas', { timeout: 30_000 }, () => {
  // Salida del convertidor antes de tratar las fotos aparte (commit 65bb674).
  it('con colores de sobra salen igual que antes', () => {
    const ANTES: Record<Dificultad, string> = {
      facil: 'dcaf47c6',
      medio: 'f42d98b4',
      // Dificil se convierte por regiones desde que se cambio el metodo de ese nivel.
      dificil: '683c1f16',
    };
    const imagen = CARICATURAS.find(([nombre]) => nombre === 'rueda de colores')![1];
    for (const dificultad of NIVELES) {
      expect(huella(convertirImagen(imagen, opciones({ dificultad }))), dificultad).toBe(
        ANTES[dificultad],
      );
    }
  });

  it.each(CARICATURAS.filter(([nombre]) => nombre.startsWith('gato')))(
    '%s: con pocos colores no se inventan tonos para llegar al minimo',
    (_, imagen) => {
      const reales = ['#141414', '#e67896', '#f09632', '#6eb45a'];
      for (const dificultad of NIVELES) {
        const { dibujo, avisos } = convertirImagen(imagen, opciones({ dificultad }));
        expect(dibujo.paleta.map((hex) => hex.toLowerCase()).sort(), dificultad).toEqual(
          [...reales].sort(),
        );
        expect(dibujo.paleta.length).toBeLessThan(COLORES_POR_NIVEL[dificultad].minimo);
        expect(avisos).toEqual([]);
      }
    },
  );
});

describe('fotos', { timeout: 30_000 }, () => {
  const ruidosa = foto(320, 240);

  it('no quita el fondo por defecto y lo avisa', () => {
    const { dibujo, avisos, fondoQuitado } = convertirImagen(ruidosa, opciones());
    expect(fondoQuitado).toBe(false);
    expect(dibujo.filas.join('')).not.toContain('.');
    expect(avisos.join()).toContain('Parece una foto');
  });

  it('quita el fondo si se pide y conserva si se pide', () => {
    expect(convertirImagen(ruidosa, opciones({ quitarFondo: true })).fondoQuitado).toBe(true);
    const conservado = convertirImagen(ruidosa, opciones({ quitarFondo: false }));
    expect(conservado.fondoQuitado).toBe(false);
    expect(conservado.avisos.join()).not.toContain('Parece una foto');
  });

  it('en una caricatura el fondo se sigue quitando', () => {
    const { fondoQuitado, avisos, dibujo } = convertirImagen(CARICATURAS[0]![1], opciones());
    expect(fondoQuitado).toBe(true);
    expect(avisos.join()).not.toContain('foto');
    expect(dibujo.filas.join('')).toContain('.');
  });

  it.each(NIVELES)(
    'respeta los colores del nivel %s y casi no deja casillas sueltas',
    (dificultad) => {
      const { dibujo } = convertirImagen(ruidosa, opciones({ dificultad }));
      expect(dibujo.paleta.length).toBeGreaterThanOrEqual(2);
      expect(dibujo.paleta.length).toBeLessThanOrEqual(COLORES_POR_NIVEL[dificultad].maximo);
      const numeros = new Uint8Array(
        dibujo.filas
          .join('')
          .split('')
          .map((c) => '.123456789abcdefghijklmno'.indexOf(c)),
      );
      const sueltas = buscarZonas({ ancho: dibujo.ancho, alto: dibujo.alto, numeros }).filter(
        (zona) => zona.length === 1,
      );
      expect(sueltas.length).toBeLessThanOrEqual(numeros.length * 0.02);
    },
  );

  it('es repetible', () => {
    expect(convertirImagen(ruidosa, opciones())).toEqual(convertirImagen(ruidosa, opciones()));
  });

  it('una foto diminuta o con partes transparentes tambien sale', () => {
    const diminuta = foto(24, 18, 3);
    expect(convertirImagen(diminuta, opciones()).dibujo.paleta.length).toBeGreaterThanOrEqual(5);
    const recortada = foto(300, 300, 5);
    for (let p = 0; p < 300 * 40; p++) recortada.datos[p * 4 + 3] = 0;
    const { dibujo } = convertirImagen(recortada, opciones({ dificultad: 'medio' }));
    expect(dibujo.paleta.length).toBeGreaterThanOrEqual(9);
  });
});

/**
 * Foto sintetica tipo gato de cerca: pelo cafe con grano, una mejilla mas clara, el fondo de un
 * lado gris cafe, dos ojos oscuros y una nariz rosada pequenos. Los cafes distan menos de la
 * distancia minima de facil en CIEDE2000, pero un nino los distingue.
 */
function fotoGato(): PixelesRGBA {
  const azar = crearAzar(21);
  const ancho = 450;
  const alto = 300;
  return crearImagen(ancho, alto, (x, y) => {
    const u = x / ancho;
    const v = y / alto;
    let base: number[];
    if (circulo(u, v, 0.33, 0.38, 0.075) || circulo(u, v, 0.64, 0.38, 0.075)) base = [15, 12, 9];
    else if (circulo(u, v, 0.5, 0.7, 0.08)) base = [200, 105, 95];
    else if (u > 0.82) base = [130, 108, 98];
    else if (circulo(u, v, 0.5, 0.75, 0.2) || v > 0.85) base = [180, 147, 132];
    else base = [148, 108, 75];
    const luz = 0.92 + 0.08 * Math.sin(u * 4 + v * 2);
    return [...base.map((c) => c * luz + (azar() - 0.5) * 50), 255];
  });
}

describe('fotos en facil', { timeout: 30_000 }, () => {
  it('conservan los cafes distinguibles y los detalles de alto contraste (ojos, nariz)', () => {
    const { dibujo } = convertirImagen(fotoGato(), opciones());
    const labs = dibujo.paleta.map((hex) => {
      const n = parseInt(hex.slice(1), 16);
      return rgbALab(n >> 16, (n >> 8) & 255, n & 255);
    });
    expect(dibujo.paleta.length, dibujo.paleta.join(' ')).toBeGreaterThanOrEqual(4);
    // Ojos: un color oscuro. Nariz: un rosado (rojo mas que amarillo).
    expect(
      labs.some(([l]) => l < 30),
      dibujo.paleta.join(' '),
    ).toBe(true);
    expect(
      labs.some(([l, a, b]) => l > 40 && a > 20 && a > b),
      dibujo.paleta.join(' '),
    ).toBe(true);
  });
});

describe('suavizar fotos', () => {
  it('aplana el grano sin mover el borde entre dos colores', () => {
    const azar = crearAzar(11);
    const imagen = crearImagen(40, 20, (x) => {
      const base = x < 20 ? [200, 60, 60] : [60, 60, 200];
      return [...base.map((c) => c + (azar() - 0.5) * 40), 255];
    });
    const { datos } = suavizarFoto(imagen, 5, 22);
    const rojo = (x: number, y: number): number => datos[(y * 40 + x) * 4]!;
    for (const y of [2, 10, 17]) {
      expect(rojo(18, y)).toBeGreaterThan(160);
      expect(rojo(21, y)).toBeLessThan(100);
    }
    const izquierda = Array.from({ length: 15 }, (_, x) => rojo(x, 10));
    expect(Math.max(...izquierda) - Math.min(...izquierda)).toBeLessThan(15);
  });

  it('no toca lo transparente ni falla con un solo pixel', () => {
    const imagen = crearImagen(3, 1, (x) => (x === 1 ? [0, 0, 0, 0] : [250, 10, 10, 255]));
    expect(Array.from(suavizarFoto(imagen, 5, 22).datos)).toEqual(Array.from(imagen.datos));
    const punto = crearImagen(1, 1, () => [1, 2, 3, 255]);
    expect(Array.from(suavizarFoto(punto, 5, 22).datos)).toEqual([1, 2, 3, 255]);
  });

  it('reducir promedia, decide la transparencia por mayoria y no agranda', () => {
    const imagen = crearImagen(4, 2, (x, y) =>
      (y === 0 && x < 2) || (y === 1 && x === 0)
        ? [0, 0, 0, 0]
        : x < 2
          ? [100, 0, 0, 255]
          : [0, 200, 0, 255],
    );
    const chica = reducir(imagen, 2, true);
    expect([chica.ancho, chica.alto]).toEqual([2, 1]);
    expect(Array.from(chica.datos)).toEqual([100, 0, 0, 0, 0, 200, 0, 255]);
    expect(reducir(imagen, 10, true)).toBe(imagen);
  });
});

describe('mayoria 3x3', () => {
  const colores = [rgbALab(200, 60, 60), rgbALab(60, 60, 200), rgbALab(10, 10, 10)].map(crearColor);
  const rejilla = (filas: string[]): Rejilla => ({
    ancho: filas[0]!.length,
    alto: filas.length,
    numeros: new Uint8Array(filas.join('').split('').map(Number)),
  });

  it('quita un pico y respeta contorno, vacias y protegidas', () => {
    const r = rejilla(['11111', '12131', '11111', '00200', '00000']);
    suavizarMayoria(r, colores, new Set([0]));
    expect(Array.from(r.numeros).join('')).toBe('1111111131111110020000000');
  });

  it('una casilla protegida no cambia', () => {
    const r = rejilla(['111', '121', '111']);
    suavizarMayoria(r, colores, new Set([4]));
    expect(r.numeros[4]).toBe(2);
  });
});
