import { ALTO_CIFRA, anchoNumero, huecoDeCasilla, letraDeCasilla } from '../logica/bloques';
import {
  canales,
  coloresDeCasillas,
  LINEA_CUADRICULA,
  type ColoresDeCasillas,
} from '../logica/colores';
import type { EstadoPintura } from '../logica/pintar';
import { ajustarVista, type Tamano, type Vista } from '../logica/vista';
import { colorTema } from './tema';

export const FUENTE = 'Nunito';
const CICLO_BRILLO_MS = 1200;

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');

interface Caja {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Dibuja el estado en un canvas, una vez por cuadro y solo lo que cambia. */
export class Lienzo {
  readonly elemento = document.createElement('canvas');
  area: Tamano = { ancho: 0, alto: 0 };
  vista: Vista = { escala: 1, x: 0, y: 0 };

  private readonly ctx: CanvasRenderingContext2D;
  private readonly colorBrillo = canales(colorTema('--brillo')).join(', ');
  /** Colores de cada numero con el color elegido de ahora. */
  private colores: ColoresDeCasillas;
  private densidad = 1;
  /** Letra y grosor de la cuadricula del cuadro que se esta dibujando, en pixeles reales. */
  private letra = 0;
  private linea = 1;
  /** Letra de los numeros: normal y en negrita maxima para el color elegido. */
  private fuente = '';
  private fuenteElegida = '';
  private cuadro = 0;
  private todo = true;
  private readonly sucios = new Set<number>();
  private brillantes: number[] = [];
  private elegido: number | null = null;

  constructor(private readonly estado: EstadoPintura) {
    const ctx = this.elemento.getContext('2d');
    if (!ctx) throw new Error('Este navegador no permite dibujar en canvas');
    this.ctx = ctx;
    this.colores = coloresDeCasillas(estado.dibujo.paleta, null);
    this.elemento.className = 'lienzo';
    this.elemento.setAttribute('role', 'img');
    this.elemento.setAttribute('aria-label', estado.dibujo.titulo);
  }

  /** Toma el tamano actual en pantalla y vuelve a mostrar el dibujo completo. */
  ajustar(): void {
    const { clientWidth: ancho, clientHeight: alto } = this.elemento;
    this.densidad = window.devicePixelRatio || 1;
    this.area = { ancho, alto };
    this.elemento.width = Math.round(ancho * this.densidad);
    this.elemento.height = Math.round(alto * this.densidad);
    this.vista = ajustarVista(this.area, this.estado.dibujo);
    this.todo = true;
    // Cambiar el tamano borra el canvas: se redibuja ya para que no parpadee.
    this.dibujar(performance.now());
  }

  cambiarVista(vista: Vista): void {
    this.vista = vista;
    this.redibujar();
  }

  redibujar(): void {
    this.todo = true;
    this.pedirCuadro();
  }

  actualizar(indices: number[]): void {
    indices.forEach((i) => this.sucios.add(i));
    this.pedirCuadro();
  }

  resaltar(indices: number[]): void {
    this.actualizar(this.brillantes);
    this.brillantes = indices;
  }

  /**
   * Foco en el color elegido: sus numeros pasan a negro y en negrita maxima, y los de los demas
   * colores se aclaran hasta casi su fondo. Los fondos no cambian. Con null todo vuelve a como
   * estaba.
   */
  elegir(numero: number | null): void {
    const antes = this.elegido;
    if (numero === antes) return;
    this.elegido = numero;
    this.colores = coloresDeCasillas(this.estado.dibujo.paleta, numero);
    // Entre dos colores los demas numeros siguen igual de claros: solo cambian los de ambos.
    if (antes === null || numero === null) {
      this.redibujar();
      return;
    }
    const { numeros } = this.estado;
    for (let i = 0; i < numeros.length; i++) {
      if (numeros[i] === antes || numeros[i] === numero) this.sucios.add(i);
    }
    this.pedirCuadro();
  }

  detener(): void {
    cancelAnimationFrame(this.cuadro);
  }

  private pedirCuadro(): void {
    this.cuadro ||= requestAnimationFrame((ahora) => {
      this.cuadro = 0;
      this.dibujar(ahora);
    });
  }

  private dibujar(ahora: number): void {
    const { ctx, densidad, vista } = this;
    // La misma letra para todos los numeros del cuadro: se fija una sola vez.
    this.letra = densidad * letraDeCasilla(vista.escala);
    this.linea = vista.escala < 14 ? 1 : Math.max(1, Math.round(densidad / 2));
    this.fuente = `800 ${this.letra}px ${FUENTE}, sans-serif`;
    this.fuenteElegida = `900 ${this.letra}px ${FUENTE}, sans-serif`;
    ctx.font = this.fuente;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    if (this.todo) {
      ctx.clearRect(0, 0, this.elemento.width, this.elemento.height);
      this.dibujarVisibles();
    } else {
      this.sucios.forEach((i) => this.dibujarCasilla(i, 0));
    }
    this.todo = false;
    this.sucios.clear();

    if (this.brillantes.length === 0) return;
    const fase = (ahora % CICLO_BRILLO_MS) / CICLO_BRILLO_MS;
    const brillo = sinMovimiento.matches ? 0.7 : 0.45 - 0.4 * Math.cos(fase * 2 * Math.PI);
    this.brillantes.forEach((i) => this.dibujarCasilla(i, brillo));
    if (!sinMovimiento.matches) this.pedirCuadro();
  }

  /**
   * Solo las casillas que se ven: de cerca, un dibujo grande queda casi todo fuera. Se dibujan
   * agrupadas por color (toda la cuadricula, luego cada fondo, luego cada numero): un dibujo de
   * 64x64 entero se redibuja en un solo cuadro al elegir un color o al ampliar.
   */
  private dibujarVisibles(): void {
    const { ctx, vista, area, estado, colores, linea, letra } = this;
    const { ancho, alto, paleta } = estado.dibujo;
    const limite = (inicio: number, largo: number, total: number) => ({
      desde: Math.max(0, Math.floor(-inicio / vista.escala)),
      hasta: Math.min(total, Math.ceil((largo - inicio) / vista.escala)),
    });
    const columnas = limite(vista.x, area.ancho, ancho);
    const filas = limite(vista.y, area.alto, alto);
    // Bordes de columnas y filas, una sola vez: miden igual que medir().
    const bordes = (inicio: number, { desde, hasta }: { desde: number; hasta: number }) =>
      Array.from({ length: hasta - desde + 1 }, (_, k) =>
        Math.round((inicio + (desde + k) * vista.escala) * this.densidad),
      );
    const xs = bordes(vista.x, columnas);
    const ys = bordes(vista.y, filas);
    const cuadricula = new Path2D();
    const sinPintar = paleta.map(() => new Path2D());
    const pintadas = paleta.map(() => new Path2D());
    /** Centro y linea base de cada numero que falta pintar, por color. */
    const cifras = paleta.map((): number[] => []);
    for (let fila = filas.desde; fila < filas.hasta; fila++) {
      const [y0, y1] = [ys[fila - filas.desde]!, ys[fila - filas.desde + 1]!];
      const base = (y0 + y1 + letra * ALTO_CIFRA) / 2;
      // La cuadricula va por tramos de casillas seguidas: menos rectangulos que dibujar.
      let tramo = -1;
      for (let columna = columnas.desde; columna <= columnas.hasta; columna++) {
        const numero = columna < columnas.hasta ? estado.numeros[fila * ancho + columna]! : 0;
        const x0 = xs[columna - columnas.desde]!;
        if (numero === 0) {
          if (tramo >= 0) cuadricula.rect(tramo, y0, x0 - tramo, y1 - y0);
          tramo = -1;
          continue;
        }
        if (tramo < 0) tramo = x0;
        const x1 = xs[columna - columnas.desde + 1]!;
        const pintada = estado.pintadas[fila * ancho + columna] !== 0;
        const fondo = (pintada ? pintadas : sinPintar)[numero - 1]!;
        fondo.rect(x0 + linea, y0 + linea, x1 - x0 - 2 * linea, y1 - y0 - 2 * linea);
        if (!pintada) cifras[numero - 1]!.push((x0 + x1) / 2, base);
      }
    }

    ctx.fillStyle = LINEA_CUADRICULA;
    ctx.fill(cuadricula);
    paleta.forEach((_, i) => {
      ctx.fillStyle = colores.sinPintar[i]!;
      ctx.fill(sinPintar[i]!);
      ctx.fillStyle = colores.pintadas[i]!;
      ctx.fill(pintadas[i]!);
    });
    const hueco = huecoDeCasilla(vista.escala) * this.densidad;
    cifras.forEach((puntos, i) => {
      const texto = String(i + 1);
      const anchoMaximo = anchoNumero(i + 1, letra, hueco);
      ctx.fillStyle = colores.numeros[i]!;
      ctx.font = i + 1 === this.elegido ? this.fuenteElegida : this.fuente;
      // Pedir un ancho maximo cuesta aunque el numero ya quepa: solo si hace falta encogerlo.
      if (ctx.measureText(texto).width <= anchoMaximo) {
        for (let k = 0; k < puntos.length; k += 2) ctx.fillText(texto, puntos[k]!, puntos[k + 1]!);
      } else {
        for (let k = 0; k < puntos.length; k += 2) {
          ctx.fillText(texto, puntos[k]!, puntos[k + 1]!, anchoMaximo);
        }
      }
    });
  }

  /**
   * Cada casilla con su cuadricula, del mismo tono en todo el dibujo, y, si falta pintarla,
   * su propio numero centrado dentro de ella.
   */
  private dibujarCasilla(indice: number, brillo: number): void {
    const { ctx, estado, linea } = this;
    const numero = estado.numeros[indice]!;
    if (numero === 0) return;
    const { ancho } = estado.dibujo;
    const { x0, x1, y0, y1 } = this.medir(indice % ancho, Math.floor(indice / ancho));
    if (x1 <= 0 || y1 <= 0 || x0 >= this.elemento.width || y0 >= this.elemento.height) return;

    const pintada = estado.pintadas[indice] !== 0;
    ctx.fillStyle = LINEA_CUADRICULA;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const [ix, iy, iancho, ialto] = [
      x0 + linea,
      y0 + linea,
      x1 - x0 - 2 * linea,
      y1 - y0 - 2 * linea,
    ];
    const { colores } = this;
    ctx.fillStyle = (pintada ? colores.pintadas : colores.sinPintar)[numero - 1]!;
    ctx.fillRect(ix, iy, iancho, ialto);
    if (brillo > 0) {
      ctx.fillStyle = `rgba(${this.colorBrillo}, ${brillo})`;
      ctx.fillRect(ix, iy, iancho, ialto);
    }
    if (pintada) return;

    const { letra } = this;
    ctx.fillStyle = colores.numeros[numero - 1]!;
    ctx.font = numero === this.elegido ? this.fuenteElegida : this.fuente;
    const base = (y0 + y1 + letra * ALTO_CIFRA) / 2;
    const hueco = huecoDeCasilla(this.vista.escala) * this.densidad;
    ctx.fillText(String(numero), (x0 + x1) / 2, base, anchoNumero(numero, letra, hueco));
  }

  /** Bordes en pixeles enteros: las casillas vecinas encajan sin rendijas. */
  private medir(columna: number, fila: number): Caja {
    const { vista, densidad } = this;
    return {
      x0: Math.round((vista.x + columna * vista.escala) * densidad),
      x1: Math.round((vista.x + (columna + 1) * vista.escala) * densidad),
      y0: Math.round((vista.y + fila * vista.escala) * densidad),
      y1: Math.round((vista.y + (fila + 1) * vista.escala) * densidad),
    };
  }
}
