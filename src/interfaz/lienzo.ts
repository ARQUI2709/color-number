import { oscurecer } from '../logica/colores';
import type { EstadoPintura } from '../logica/pintar';
import { ajustarVista, numeroLegible, type Tamano, type Vista } from '../logica/vista';

export const FUENTE = 'Nunito';
const PENDIENTE = { fondo: '#eef1f2', linea: '#989a9c', numero: '#123c36' };
const BRILLO = '250, 233, 155';
const CICLO_BRILLO_MS = 1200;

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');

/** Dibuja el estado en un canvas, una vez por cuadro y solo lo que cambia. */
export class Lienzo {
  readonly elemento = document.createElement('canvas');
  area: Tamano = { ancho: 0, alto: 0 };
  vista: Vista = { escala: 1, x: 0, y: 0 };

  private readonly ctx: CanvasRenderingContext2D;
  private readonly bordes: string[];
  private densidad = 1;
  private cuadro = 0;
  private todo = true;
  private readonly sucias = new Set<number>();
  private brillantes: number[] = [];

  constructor(private readonly estado: EstadoPintura) {
    const ctx = this.elemento.getContext('2d');
    if (!ctx) throw new Error('Este navegador no permite dibujar en canvas');
    this.ctx = ctx;
    this.bordes = estado.dibujo.paleta.map((color) => oscurecer(color, 0.75));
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
    indices.forEach((i) => this.sucias.add(i));
    this.pedirCuadro();
  }

  resaltar(indices: number[]): void {
    this.actualizar(this.brillantes);
    this.brillantes = indices;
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
    if (this.todo) {
      this.ctx.clearRect(0, 0, this.elemento.width, this.elemento.height);
      this.estado.numeros.forEach((_, i) => this.dibujarCasilla(i, 0));
    } else {
      this.sucias.forEach((i) => this.dibujarCasilla(i, 0));
    }
    this.todo = false;
    this.sucias.clear();

    if (this.brillantes.length === 0) return;
    const fase = (ahora % CICLO_BRILLO_MS) / CICLO_BRILLO_MS;
    const brillo = sinMovimiento.matches ? 0.7 : 0.45 - 0.4 * Math.cos(fase * 2 * Math.PI);
    this.brillantes.forEach((i) => this.dibujarCasilla(i, brillo));
    if (!sinMovimiento.matches) this.pedirCuadro();
  }

  private dibujarCasilla(indice: number, brillo: number): void {
    const { ctx, vista, densidad, estado } = this;
    const numero = estado.numeros[indice]!;
    if (numero === 0) return;

    const columna = indice % estado.dibujo.ancho;
    const fila = Math.floor(indice / estado.dibujo.ancho);
    // Bordes en pixeles enteros: las casillas vecinas encajan sin rendijas.
    const x0 = Math.round((vista.x + columna * vista.escala) * densidad);
    const x1 = Math.round((vista.x + (columna + 1) * vista.escala) * densidad);
    const y0 = Math.round((vista.y + fila * vista.escala) * densidad);
    const y1 = Math.round((vista.y + (fila + 1) * vista.escala) * densidad);
    const pintada = estado.pintadas[indice] === 1;
    const linea = Math.max(1, Math.round(densidad / 2));

    ctx.fillStyle = pintada ? this.bordes[numero - 1]! : PENDIENTE.linea;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = pintada ? estado.dibujo.paleta[numero - 1]! : PENDIENTE.fondo;
    ctx.fillRect(x0 + linea, y0 + linea, x1 - x0 - 2 * linea, y1 - y0 - 2 * linea);
    if (pintada) return;

    if (brillo > 0) {
      ctx.fillStyle = `rgba(${BRILLO}, ${brillo})`;
      ctx.fillRect(x0 + linea, y0 + linea, x1 - x0 - 2 * linea, y1 - y0 - 2 * linea);
    }
    if (!numeroLegible(numero, vista.escala)) return;
    const proporcion = numero < 10 ? 0.68 : 0.58;
    ctx.font = `800 ${vista.escala * densidad * proporcion}px ${FUENTE}, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PENDIENTE.numero;
    // Las cifras de Nunito miden 0,705 em de alto: asi quedan centradas en vertical.
    const base = (y0 + y1) / 2 + vista.escala * densidad * proporcion * 0.3525;
    ctx.fillText(String(numero), (x0 + x1) / 2, base);
  }
}
