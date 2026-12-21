import { spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  convertirImagen,
  LADOS_POR_NIVEL,
  type OpcionesConversion,
  type PixelesRGBA,
} from '../src/logica/convertir';
import { COLORES_POR_NIVEL, leerDibujo, type Dificultad } from '../src/logica/dibujo';
import { caracterANumero, numeroACaracter } from '../src/logica/numeros';
import { fusionarColores } from '../src/logica/simplificar';
import { crearColor } from '../src/logica/agrupar';
import { leerJson } from './ayudas';

const NIVELES: Dificultad[] = ['facil', 'medio', 'dificil'];
const VACIO = [0, 0, 0, 0];

function opciones(extra: Partial<OpcionesConversion> = {}): OpcionesConversion {
  return {
    id: 'prueba',
    titulo: 'Prueba',
    tema: 'animales',
    dificultad: 'facil',
    credito: { autor: '', licencia: '', url: '' },
    ...extra,
  };
}

function rgba(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255, 255];
}

function crearImagen(
  ancho: number,
  alto: number,
  color: (x: number, y: number) => number[],
): PixelesRGBA {
  const datos = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) datos.set(color(x, y), (y * ancho + x) * 4);
  }
  return { ancho, alto, datos };
}

/** Animal de colores lisos con un ojo pequeno, en coordenadas de 0 a 1. */
function animal(x: number, y: number): string | null {
  const circulo = (cx: number, cy: number, r: number): boolean => Math.hypot(x - cx, y - cy) < r;
  if (circulo(0.36, 0.32, 0.022)) return '#111111';
  if (circulo(0.4, 0.62, 0.14)) return '#F6E39A';
  if (circulo(0.4, 0.35, 0.18)) return '#5FB84A';
  if (circulo(0.5, 0.62, 0.26)) return '#5FB84A';
  if (x > 0.7 && x < 0.95 && y > 0.6 && y < 0.72) return '#E8772E';
  if (y > 0.8 && y < 0.95 && x > 0.35 && x < 0.65) return '#6D4C41';
  return null;
}

function figura(lado: number, fondo: number[]): PixelesRGBA {
  return crearImagen(lado, lado, (x, y) => {
    const color = animal(x / lado, y / lado);
    return color ? rgba(color) : fondo;
  });
}

const PALETA_PUNTOS = ['#D32F2F', '#1976D2', '#FBC02D', '#388E3C', '#7B1FA2', '#000000'];
const PUNTOS = [
  '....1111....',
  '..11111111..',
  '.1163116311.',
  '.1111111111.',
  '222222222222',
  '244444444442',
  '245555555542',
  '244444444442',
  '222222222222',
  '..33....33..',
];

function pixelArt(paso: number, fondo: number[], margen = 0): PixelesRGBA {
  const lado = Math.round((12 + 2 * margen) * paso);
  return crearImagen(lado, lado, (x, y) => {
    const caracter = PUNTOS[Math.floor(y / paso) - margen]?.[Math.floor(x / paso) - margen] ?? '.';
    return caracter === '.' ? fondo : rgba(PALETA_PUNTOS[Number(caracter) - 1]!);
  });
}

/** Colores de cada casilla, para comparar sin depender de la numeracion. */
function pintado({ dibujo }: ReturnType<typeof convertirImagen>): string[][] {
  return dibujo.filas.map((fila) =>
    [...fila].map((c) => dibujo.paleta[caracterANumero(c) - 1] ?? '.'),
  );
}

const PINTADO_PUNTOS = PUNTOS.map((fila) =>
  [...fila].map((c) => (c === '.' ? '.' : PALETA_PUNTOS[Number(c) - 1]!)),
);

const TRES_IMAGENES: [string, PixelesRGBA][] = [
  ['figura plana', figura(300, VACIO)],
  ['pixel art', pixelArt(20, VACIO)],
  ['fondo de color', figura(300, rgba('#8ECAE6'))],
];

describe('las tres imagenes de prueba', () => {
  it.each(TRES_IMAGENES)('%s: valida y repetible en facil', (_, imagen) => {
    const primera = convertirImagen(imagen, opciones());
    expect(leerDibujo(JSON.parse(JSON.stringify(primera.dibujo)))).toEqual(primera.dibujo);
    expect(convertirImagen(imagen, opciones())).toEqual(primera);
  });

  it.each(NIVELES)('la figura plana cumple tamano y colores del nivel %s', (dificultad) => {
    const { dibujo } = convertirImagen(figura(400, VACIO), opciones({ dificultad }));
    const lado = Math.max(dibujo.ancho, dibujo.alto);
    const { minimo, maximo } = COLORES_POR_NIVEL[dificultad];
    expect(lado).toBeGreaterThanOrEqual(LADOS_POR_NIVEL[dificultad].minimo);
    expect(lado).toBeLessThanOrEqual(LADOS_POR_NIVEL[dificultad].maximo);
    expect(dibujo.paleta.length).toBeGreaterThanOrEqual(minimo);
    expect(dibujo.paleta.length).toBeLessThanOrEqual(maximo);
  });

  it('numera de mayor a menor cantidad de casillas', () => {
    for (const [, imagen] of TRES_IMAGENES) {
      const { dibujo } = convertirImagen(imagen, opciones());
      const texto = dibujo.filas.join('');
      const cuenta = dibujo.paleta.map((_, i) => texto.split(numeroACaracter(i + 1)).length);
      expect(cuenta).toEqual([...cuenta].sort((a, b) => b - a));
    }
  });
});

describe('fondo y recorte', () => {
  it('el fondo de color da el mismo dibujo que el transparente', () => {
    const conFondo = convertirImagen(figura(300, rgba('#8ECAE6')), opciones());
    expect(pintado(conFondo)).toEqual(pintado(convertirImagen(figura(300, VACIO), opciones())));
  });

  it('se puede conservar el fondo', () => {
    const imagen = figura(300, rgba('#8ECAE6'));
    const { dibujo } = convertirImagen(imagen, opciones({ quitarFondo: false }));
    expect(dibujo.filas.join('')).not.toContain('.');
    expect(dibujo.paleta).toContain('#8ECAE6');
  });

  it('quita un fondo en degradado', () => {
    const cielo = crearImagen(300, 300, (x, y) => {
      const color = animal(x / 300, y / 300);
      return color ? rgba(color) : [150 + y / 6, 200 + y / 10, 240, 255];
    });
    const esperado = pintado(convertirImagen(figura(300, VACIO), opciones()));
    expect(pintado(convertirImagen(cielo, opciones()))).toEqual(esperado);
  });

  it('avisa si el borde no tiene un color de fondo', () => {
    const mosaico = crearImagen(320, 320, (x, y) => {
      const n = (Math.floor(x / 20) * 7 + Math.floor(y / 20) * 5) % 12;
      return rgba(['#D00000', '#00A000', '#0000D0', '#D0D000', '#D000D0', '#00D0D0'][n % 6]!).map(
        (c, i) => (i < 3 && n > 5 ? c >> 1 : c),
      );
    });
    expect(convertirImagen(mosaico, opciones()).avisos.join()).toContain('fondo no es liso');
  });

  it('usa solo el recorte pedido, aunque se salga de la imagen', () => {
    const imagen = pixelArt(20, VACIO);
    const { dibujo } = convertirImagen(
      imagen,
      opciones({ recorte: { x: 0, y: 80, ancho: 9999, alto: 9999 } }),
    );
    expect([dibujo.ancho, dibujo.alto]).toEqual([12, 6]);
  });

  it('rechaza un recorte vacio', () => {
    const recorte = { x: 500, y: 0, ancho: 10, alto: 10 };
    expect(() => convertirImagen(figura(300, VACIO), opciones({ recorte }))).toThrow('recorte');
  });

  it('no deforma: una figura el doble de ancha queda el doble de ancha', () => {
    const imagen = crearImagen(400, 400, (x, y) =>
      Math.hypot((x - 200) / 2, y - 200) < 80 ? rgba('#5FB84A') : VACIO,
    );
    const { dibujo } = convertirImagen(imagen, opciones());
    expect([dibujo.ancho, dibujo.alto]).toEqual([16, 8]);
  });
});

describe('pixel art', () => {
  it.each([
    ['a tamano real', pixelArt(1, VACIO)],
    ['ampliado', pixelArt(20, VACIO)],
    ['ampliado, con fondo y margen', pixelArt(20, rgba('#FFFFFF'), 2)],
    ['con paso no entero', pixelArt(12.4, VACIO, 1)],
    ['de mas de 1024 pixeles', pixelArt(110, VACIO)],
  ])('lee punto a punto %s', (_, imagen) => {
    expect(pintado(convertirImagen(imagen, opciones()))).toEqual(PINTADO_PUNTOS);
  });

  it('repite puntos enteros si el nivel pide mas casillas', () => {
    const { dibujo } = convertirImagen(pixelArt(20, VACIO), opciones({ dificultad: 'medio' }));
    expect([dibujo.ancho, dibujo.alto]).toEqual([24, 20]);
  });
});

describe('colores', () => {
  const franjas = (colores: string[]): PixelesRGBA =>
    crearImagen(320, 320, (_, y) => rgba(colores[Math.floor((y * colores.length) / 320)]!));

  it('conserva el color exacto y no el promedio', () => {
    const { dibujo } = convertirImagen(figura(300, VACIO), opciones());
    expect(dibujo.paleta).toEqual(expect.arrayContaining(['#5FB84A', '#F6E39A', '#E8772E']));
  });

  it('conserva el ojo aunque ocupe menos de media casilla', () => {
    const { dibujo } = convertirImagen(figura(600, VACIO), opciones());
    expect(dibujo.paleta).toContain('#111111');
  });

  it('une los colores que un nino no distingue', () => {
    const imagen = franjas(['#D32F2F', '#D53131', '#1976D2', '#FBC02D', '#388E3C', '#7B1FA2']);
    const { dibujo } = convertirImagen(imagen, opciones({ quitarFondo: false }));
    expect(dibujo.paleta).toHaveLength(5);
  });

  it('un solo color recibe luces y sombras y se avisa', () => {
    const imagen = crearImagen(300, 300, (x, y) =>
      Math.hypot(x - 150, y - 150) < 120 ? rgba('#5FB84A') : VACIO,
    );
    const { dibujo, avisos } = convertirImagen(imagen, opciones());
    expect(dibujo.paleta).toHaveLength(5);
    expect(dibujo.paleta[0]).toBe('#5FB84A');
    expect(avisos.join()).toContain('un solo color');
    expect(() => convertirImagen(imagen, opciones({ dificultad: 'dificil' }))).toThrow(
      'necesita al menos 12. Prueba un nivel más fácil',
    );
  });

  it('acepta 24 colores y reduce 25 a 24', () => {
    const colores = Array.from({ length: 25 }, (_, i) =>
      crearColor([
        25 + 15 * Math.floor(i / 5),
        60 * Math.cos(i * 1.2566),
        60 * Math.sin(i * 1.2566),
      ]),
    );
    for (const cantidad of [24, 25]) {
      const numeros = Uint8Array.from({ length: cantidad * 4 }, (_, i) => (i % cantidad) + 1);
      const rejilla = { ancho: cantidad, alto: 4, numeros };
      fusionarColores(rejilla, colores, 12, 24);
      expect(new Set(rejilla.numeros).size).toBe(24);
    }
  });

  it('respeta el maximo del nivel con muchos colores', () => {
    const imagen = crearImagen(480, 480, (x, y) => [
      Math.floor(x / 80) * 51,
      Math.floor(y / 80) * 51,
      ((Math.floor(x / 80) + Math.floor(y / 80)) % 3) * 127,
      255,
    ]);
    for (const dificultad of NIVELES) {
      const { dibujo } = convertirImagen(imagen, opciones({ dificultad, quitarFondo: false }));
      expect(dibujo.paleta.length).toBeLessThanOrEqual(COLORES_POR_NIVEL[dificultad].maximo);
    }
  });
});

describe('imagenes que no sirven', () => {
  it('rechaza pixeles danados o vacios', () => {
    const datos = new Uint8ClampedArray(10);
    expect(() => convertirImagen({ ancho: 2, alto: 2, datos }, opciones())).toThrow('dañada');
    const nada = { ancho: 0, alto: 0, datos: new Uint8ClampedArray() };
    expect(() => convertirImagen(nada, opciones())).toThrow('dañada');
  });

  it('rechaza una imagen transparente o que es toda fondo', () => {
    const lisa = (color: number[]): PixelesRGBA => crearImagen(50, 50, () => color);
    expect(() => convertirImagen(lisa(VACIO), opciones())).toThrow('transparente');
    expect(() => convertirImagen(lisa(rgba('#FFFFFF')), opciones())).toThrow('parece fondo');
  });

  it('avisa si quedo casi vacio', () => {
    const cruz = crearImagen(320, 320, (x, y) =>
      Math.abs(x - y) < 22 ? rgba(PALETA_PUNTOS[Math.floor(x / 64)]!) : VACIO,
    );
    expect(convertirImagen(cruz, opciones()).avisos.join()).toContain('casi vacío');
  });

  it('avisa si quedaron demasiadas zonas', () => {
    const confeti = crearImagen(320, 320, (x, y) => {
      const n = (Math.floor(x / 20) * 2 + Math.floor(y / 20) * 3) % 5;
      return rgba(PALETA_PUNTOS[n]!);
    });
    const { avisos } = convertirImagen(confeti, opciones({ quitarFondo: false }));
    expect(avisos.join()).toContain('demasiadas zonas');
  });
});

describe('herramientas/convertir.mjs', () => {
  it('convierte el icono, informa de la imagen danada y continua', { timeout: 30_000 }, () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'convertir-'));
    try {
      writeFileSync(join(carpeta, 'a-danada.png'), 'no es una imagen');
      writeFileSync(join(carpeta, 'b-icono.png'), readFileSync('public/iconos/icono-512.png'));
      const salida = join(carpeta, 'salida');
      const argumentos = ['herramientas/convertir.mjs', carpeta, '--nivel', 'dificil'];
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [...argumentos, '--salida', salida],
        { encoding: 'utf8' },
      );
      expect(stderr).toContain('a-danada.png: El archivo no es un PNG.');
      expect(stdout).toContain('1 de 2 convertidas');
      expect(status).toBe(1);
      expect(existsSync(join(salida, 'a-danada.json'))).toBe(false);
      const dibujo = leerDibujo(leerJson(join(salida, 'b-icono.json')));
      expect([dibujo.ancho, dibujo.alto]).toEqual([40, 38]);
      const revision = readFileSync(join(salida, 'revision.html'), 'utf8');
      for (const texto of ['Original', 'Numerado', 'Resultado', 'No se convirtió']) {
        expect(revision).toContain(texto);
      }
    } finally {
      rmSync(carpeta, { recursive: true });
    }
  });
});
