import { describe, expect, it } from 'vitest';
import { crearColor } from '../src/logica/agrupar';
import { convertirImagen, type PixelesRGBA } from '../src/logica/convertir';
import { COLORES_POR_NIVEL, leerDibujo, type Dificultad } from '../src/logica/dibujo';
import { diferencia2000, rgbALab, type Lab } from '../src/logica/lab';
import { adelgazar, transformarDistancia } from '../src/logica/mascaras';
import { elegirPaleta, PESO_LUZ, segmentar, unirVecinas } from '../src/logica/regiones';
import { DISTANCIA_MINIMA, separarColores } from '../src/logica/simplificar';

const NIVELES: Dificultad[] = ['facil', 'medio', 'dificil'];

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

function opciones(dificultad: Dificultad) {
  return {
    id: 'prueba',
    titulo: 'Prueba',
    tema: 'animales',
    dificultad,
    credito: { autor: '', licencia: '', url: '' },
  };
}

function cuantas(zonas: Int32Array): number {
  return new Set([...zonas].filter(Boolean)).size;
}

/** Numeros repetibles para el ruido de las pruebas. */
function azar(semilla: number): () => number {
  let s = semilla;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('CIEDE2000', () => {
  // Pares de Sharma, Wu y Dalal (2005), tabla 1, con su valor publicado.
  const PARES: [Lab, Lab, number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
    [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
    [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[50, 2.5, 0], [58, 24, 15], 19.4535],
    [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
    [[35.0831, -44.1164, 3.7933], [35.0232, -40.0716, 1.5901], 1.8645],
    [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
    [[90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447], 1.4441],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];

  it.each(PARES)('%j contra %j da %f', (a, b, esperado) => {
    expect(diferencia2000(a, b)).toBeCloseTo(esperado, 3);
    expect(diferencia2000(b, a)).toBeCloseTo(esperado, 3);
  });

  it('un color consigo mismo da 0 y kL menor da mas peso a la luz', () => {
    expect(diferencia2000([40, 10, -5], [40, 10, -5])).toBe(0);
    const a: Lab = [40, 0, 0];
    const b: Lab = [50, 0, 0];
    expect(diferencia2000(a, b, 0.75)).toBeGreaterThan(diferencia2000(a, b));
  });
});

describe('segmentar (Felzenszwalb)', () => {
  const figura = (imagen: PixelesRGBA): Uint8Array =>
    new Uint8Array(imagen.ancho * imagen.alto).fill(1);

  it('dos mitades de colores distintos dan dos zonas, aun con ruido', () => {
    const r = azar(7);
    const limpia = crearImagen(40, 20, (x) => (x < 20 ? [220, 40, 40, 255] : [40, 60, 220, 255]));
    const ruidosa = crearImagen(40, 20, (x) => {
      const base = x < 20 ? [220, 40, 40] : [40, 60, 220];
      return [...base.map((c) => c + Math.round((r() - 0.5) * 16)), 255];
    });
    for (const imagen of [limpia, ruidosa]) {
      // Sin suavizado: con el, la columna de transicion es una zona angosta aparte.
      const zonas = segmentar(imagen, figura(imagen), 80, 20, 0);
      expect(cuantas(zonas)).toBe(2);
      expect(zonas[0]).not.toBe(zonas[39]);
      expect(zonas[0]).toBe(zonas[19 * 40 + 19]);
    }
  });

  it('una mota menor que el tamano minimo se une a su vecina', () => {
    const imagen = crearImagen(30, 30, (x, y) =>
      x >= 10 && x < 12 && y >= 10 && y < 12 ? [0, 0, 0, 255] : [250, 250, 250, 255],
    );
    expect(cuantas(segmentar(imagen, figura(imagen), 80, 10, 0))).toBe(1);
    expect(cuantas(segmentar(imagen, figura(imagen), 80, 2, 0))).toBe(2);
    // Con suavizado, el halo de la mota tambien es mas chico que el minimo.
    expect(cuantas(segmentar(imagen, figura(imagen), 80, 60))).toBe(1);
  });

  it('fuera de la figura queda 0 y es repetible', () => {
    const imagen = crearImagen(20, 20, (x, y) => [x * 12, y * 12, 100, 255]);
    const mascara = new Uint8Array(400);
    for (let p = 0; p < 200; p++) mascara[p] = 1;
    const zonas = segmentar(imagen, mascara, 50, 4);
    expect([...zonas.slice(200)].every((z) => z === 0)).toBe(true);
    expect([...zonas.slice(0, 200)].every((z) => z > 0)).toBe(true);
    expect(segmentar(imagen, mascara, 50, 4)).toEqual(zonas);
  });

  it('une zonas vecinas de color medio casi igual', () => {
    const imagen = crearImagen(20, 10, (x) =>
      x < 10 ? [100, 100, 100, 255] : [108, 100, 100, 255],
    );
    const zonas = Int32Array.from({ length: 200 }, (_, p) => (p % 20 < 10 ? 1 : 2));
    expect(cuantas(unirVecinas(zonas, imagen, 14))).toBe(1);
    expect(cuantas(unirVecinas(zonas, imagen, 5))).toBe(2);
  });
});

describe('mascaras', () => {
  it('la distancia euclidea es exacta', () => {
    const r = azar(3);
    const [w, h] = [23, 17];
    const semillas = Uint8Array.from({ length: w * h }, () => (r() < 0.05 ? 1 : 0));
    semillas[0] = 1;
    const { d2, cerca } = transformarDistancia(semillas, w, h);
    for (let p = 0; p < w * h; p++) {
      let menor = Infinity;
      for (let q = 0; q < w * h; q++) {
        if (!semillas[q]) continue;
        menor = Math.min(
          menor,
          ((p % w) - (q % w)) ** 2 + (Math.floor(p / w) - Math.floor(q / w)) ** 2,
        );
      }
      expect(d2[p]).toBe(menor);
      const q = cerca[p]!;
      expect(semillas[q]).toBe(1);
      expect(((p % w) - (q % w)) ** 2 + (Math.floor(p / w) - Math.floor(q / w)) ** 2).toBe(menor);
    }
  });

  it('adelgazar deja una barra gruesa en una linea continua de un pixel', () => {
    const [w, h] = [30, 9];
    const barra = Uint8Array.from({ length: w * h }, (_, p) => {
      const [x, y] = [p % w, Math.floor(p / w)];
      return x >= 2 && x < 28 && y >= 2 && y < 7 ? 1 : 0;
    });
    const linea = adelgazar(barra, w, h);
    const porColumna = Array.from({ length: w }, (_, x) =>
      Array.from({ length: h }, (_, y) => linea[y * w + x]!).reduce((a, b) => a + b, 0),
    );
    expect(porColumna.slice(5, 25).every((n) => n === 1)).toBe(true);
    expect(linea.every((v, p) => !v || barra[p])).toBe(true);
  });
});

describe('distancia minima de la paleta', () => {
  const a: Lab = [50, 20, 10];
  const b: Lab = [56, 26, 10];
  const justa = diferencia2000(a, b, PESO_LUZ);

  it('elegirPaleta conserva dos colores justo en el umbral y une los de debajo', () => {
    expect(elegirPaleta([a, b], [10, 5], 24, justa).paleta).toHaveLength(2);
    const unidos = elegirPaleta([a, b], [10, 5], 24, justa + 1e-9);
    expect(unidos.paleta).toEqual([a]);
    expect(unidos.asignacion).toEqual([0, 0]);
  });

  it('elegirPaleta no pasa de k colores ni deja pares mas cerca que la minima', () => {
    const labs: Lab[] = Array.from({ length: 60 }, (_, i) => [
      20 + (i % 7) * 10,
      Math.cos(i) * 40,
      Math.sin(i * 1.7) * 40,
    ]);
    const pesos = labs.map((_, i) => 60 - i);
    const { paleta } = elegirPaleta(labs, pesos, 10, 12);
    expect(paleta.length).toBeLessThanOrEqual(10);
    for (let i = 0; i < paleta.length; i++) {
      for (let j = i + 1; j < paleta.length; j++) {
        expect(diferencia2000(paleta[i]!, paleta[j]!, PESO_LUZ)).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('separarColores une el par bajo el umbral y deja el que esta justo en el', () => {
    const colores = [crearColor(a), crearColor(b)];
    const d = diferencia2000(colores[0]!.lab, colores[1]!.lab, PESO_LUZ);
    const crear = () => ({ ancho: 3, alto: 1, numeros: Uint8Array.from([1, 1, 2]) });
    const igual = crear();
    separarColores(igual, colores, d);
    expect([...igual.numeros]).toEqual([1, 1, 2]);
    const unida = crear();
    separarColores(unida, colores, d + 1e-9);
    expect([...unida.numeros]).toEqual([1, 1, 1]);
  });

  it('separarColores, ya en el minimo del nivel, no une colores vivos distinguibles', () => {
    // Crema de una pared y amarillo del sol: menos de 12 en CIEDE2000, pero se distinguen.
    // Dos negros casi iguales si se unen aunque el dibujo quede bajo el minimo.
    const colores = [
      crearColor(rgbALab(250, 220, 120)),
      crearColor(rgbALab(255, 210, 40)),
      crearColor(rgbALab(30, 30, 30)),
      crearColor(rgbALab(38, 34, 36)),
    ];
    const crear = () => ({ ancho: 8, alto: 1, numeros: Uint8Array.from([1, 1, 1, 2, 2, 3, 3, 4]) });
    const enMinimo = crear();
    separarColores(enMinimo, colores, DISTANCIA_MINIMA.facil, 5);
    expect([...enMinimo.numeros]).toEqual([1, 1, 1, 2, 2, 3, 3, 3]);
    const sobran = crear();
    separarColores(sobran, colores, DISTANCIA_MINIMA.facil, 2);
    expect([...sobran.numeros]).toEqual([1, 1, 1, 1, 1, 3, 3, 3]);
  });

  it.each(NIVELES)('en %s ningun par de la paleta queda bajo la distancia minima', (nivel) => {
    // Tres negros casi iguales, dos azules casi iguales y colores bien distintos.
    const colores = [
      [30, 30, 30],
      [38, 34, 36],
      [24, 26, 40],
      [140, 196, 235],
      [146, 200, 238],
      [230, 60, 50],
      [250, 210, 80],
      [80, 170, 70],
    ];
    const imagen = crearImagen(320, 320, (x, y) => [
      ...colores[(Math.floor(x / 40) + Math.floor(y / 80) * 3) % colores.length]!,
      255,
    ]);
    const { dibujo } = convertirImagen(imagen, { ...opciones(nivel), quitarFondo: false });
    const labs = dibujo.paleta.map((hex) => {
      const n = parseInt(hex.slice(1), 16);
      return rgbALab(n >> 16, (n >> 8) & 255, n & 255);
    });
    for (let i = 0; i < labs.length; i++) {
      for (let j = i + 1; j < labs.length; j++) {
        const d = diferencia2000(labs[i]!, labs[j]!, PESO_LUZ);
        expect(d, `${dibujo.paleta[i]} ${dibujo.paleta[j]}`).toBeGreaterThanOrEqual(
          DISTANCIA_MINIMA[nivel] - 0.01,
        );
      }
    }
  });
});

describe('nivel dificil por regiones', () => {
  it('una figura grande usa el lado de 64 casillas, repetible', () => {
    const imagen = crearImagen(700, 500, (x, y) => {
      if (Math.hypot(x - 350, y - 250) < 200) return [95, 184, 74, 255];
      if (Math.hypot(x - 350, y - 250) < 210) return [20, 20, 20, 255];
      return [0, 0, 0, 0];
    });
    const primera = convertirImagen(imagen, opciones('dificil'));
    expect(Math.max(primera.dibujo.ancho, primera.dibujo.alto)).toBe(64);
    expect(convertirImagen(imagen, opciones('dificil'))).toEqual(primera);
    expect(leerDibujo(JSON.parse(JSON.stringify(primera.dibujo)))).toEqual(primera.dibujo);
  });

  it('una foto con mucho color no pasa del maximo del nivel', () => {
    const r = azar(11);
    const imagen = crearImagen(400, 300, (x, y) => [
      (x * 255) / 400 + (r() - 0.5) * 30,
      (y * 255) / 300 + (r() - 0.5) * 30,
      ((x + y) % 120) * 2,
      255,
    ]);
    for (const nivel of NIVELES) {
      const { dibujo } = convertirImagen(imagen, opciones(nivel));
      expect(dibujo.paleta.length).toBeLessThanOrEqual(COLORES_POR_NIVEL[nivel].maximo);
    }
  });

  it('una linea fina de color no se vuelve un color propio', () => {
    // Un circulo con una raya fina violeta: la raya no debe quedar en la paleta.
    const imagen = crearImagen(640, 640, (x, y) => {
      if (Math.hypot(x - 320, y - 320) >= 280) return [0, 0, 0, 0];
      if (Math.abs(y - 320) < 2) return [150, 60, 200, 255];
      return y < 320 ? [240, 150, 50, 255] : [90, 170, 230, 255];
    });
    const { dibujo } = convertirImagen(imagen, opciones('dificil'));
    expect(dibujo.paleta).not.toContain('#963CC8');
    expect(dibujo.paleta).toHaveLength(2);
  });

  it('las lineas oscuras finas se dibujan continuas', () => {
    const imagen = crearImagen(640, 640, (x, y) => {
      if (Math.hypot(x - 320, y - 320) >= 280) return [0, 0, 0, 0];
      if (Math.abs(x - 320) < 3) return [15, 15, 15, 255];
      return [250, 220, 120, 255];
    });
    const { dibujo } = convertirImagen(imagen, opciones('dificil'));
    const tinta = dibujo.paleta.indexOf('#0F0F0F') + 1;
    expect(tinta).toBeGreaterThan(0);
    // Toda fila con figura cruza la linea oscura.
    const caracter = '.123456789abcdefghijklmno'[tinta]!;
    const centro = dibujo.filas.slice(dibujo.alto * 0.1, dibujo.alto * 0.9);
    for (const fila of centro) expect(fila).toContain(caracter);
  });

  it('una imagen diminuta sigue dando un dibujo valido', () => {
    const imagen = crearImagen(5, 4, (x, y) =>
      (x + y) % 2 ? [200, 30, 30, 255] : [30, 30, 200, 255],
    );
    const { dibujo } = convertirImagen(imagen, { ...opciones('dificil'), quitarFondo: false });
    expect(leerDibujo(JSON.parse(JSON.stringify(dibujo)))).toEqual(dibujo);
  });
});
