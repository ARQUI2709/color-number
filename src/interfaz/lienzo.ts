import { agrupar, ALTO_CIFRA, casillasDe, tamanoLetra, type Bloque } from '../logica/bloques';
import { canales, grisesDePaleta, oscurecer } from '../logica/colores';
import type { EstadoPintura } from '../logica/pintar';
import { ajustarVista, type Tamano, type Vista } from '../logica/vista';
import { colorTema } from './tema';

export const FUENTE = 'Nunito';
/** Separa numeros distintos: la figura se entiende aunque dos grises vecinos se parezcan. */
const CONTORNO = '#5c5f61';
const CICLO_BRILLO_MS = 1200;
/** Cambio de escala que rehace los bloques: un pellizco casi quieto no los hace parpadear. */
const CAMBIO_ESCALA = 0.05;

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
  private readonly colorNumero = colorTema('--texto');
  private readonly colorBrillo = canales(colorTema('--brillo')).join(', ');
  private readonly bordes: string[];
  private readonly grises: string[];
  private readonly lineas: string[];
  /**
   * Reparto de todo el dibujo, pintado o no: al pintar, un bloque se parte por dentro
   * y los demas numeros no se mueven.
   */
  private bloques: Bloque[] = [];
  private readonly bloqueDe: Uint16Array;
  private escalaBloques = 0;
  private densidad = 1;
  private cuadro = 0;
  private todo = true;
  private readonly sucios = new Set<number>();
  private brillantes: number[] = [];

  constructor(private readonly estado: EstadoPintura) {
    const ctx = this.elemento.getContext('2d');
    if (!ctx) throw new Error('Este navegador no permite dibujar en canvas');
    this.ctx = ctx;
    this.bordes = estado.dibujo.paleta.map((color) => oscurecer(color, 0.75));
    this.grises = grisesDePaleta(estado.dibujo.paleta);
    this.lineas = this.grises.map((gris) => oscurecer(gris, 0.88));
    this.bloqueDe = new Uint16Array(estado.numeros.length);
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
    // El primer cuadro dibuja todo: antes de el todavia no hay bloques.
    indices.forEach((i) => this.sucios.add(this.bloqueDe[i]!));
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

  private repartir(): void {
    const { estado, vista } = this;
    if (Math.abs(this.escalaBloques / vista.escala - 1) < CAMBIO_ESCALA) return;
    this.escalaBloques = vista.escala;
    const { ancho } = estado.dibujo;
    this.bloques = agrupar([...estado.numeros.keys()], estado.numeros, ancho, vista.escala);
    this.bloques.forEach((bloque, i) => {
      for (const casilla of casillasDe(bloque, ancho)) this.bloqueDe[casilla] = i;
    });
  }

  private dibujar(ahora: number): void {
    if (this.todo) {
      this.repartir();
      this.ctx.clearRect(0, 0, this.elemento.width, this.elemento.height);
      this.bloques.forEach((bloque) => this.dibujarBloque(bloque, 0));
    } else {
      this.sucios.forEach((i) => this.dibujarBloque(this.bloques[i]!, 0));
    }
    this.todo = false;
    this.sucios.clear();

    if (this.brillantes.length === 0) return;
    const fase = (ahora % CICLO_BRILLO_MS) / CICLO_BRILLO_MS;
    const brillo = sinMovimiento.matches ? 0.7 : 0.45 - 0.4 * Math.cos(fase * 2 * Math.PI);
    new Set(this.brillantes.map((i) => this.bloqueDe[i]!)).forEach((i) =>
      this.dibujarBloque(this.bloques[i]!, brillo),
    );
    if (!sinMovimiento.matches) this.pedirCuadro();
  }

  /** Las casillas pintadas van sueltas; las pendientes, en trozos con su numero. */
  private dibujarBloque(bloque: Bloque, brillo: number): void {
    const { vista, area, estado } = this;
    const x = vista.x + bloque.columna * vista.escala;
    const y = vista.y + bloque.fila * vista.escala;
    if (x > area.ancho || x + bloque.ancho * vista.escala < 0) return;
    if (y > area.alto || y + bloque.alto * vista.escala < 0) return;

    const { ancho } = estado.dibujo;
    const casillas = casillasDe(bloque, ancho);
    const pendientes = casillas.filter((i) => estado.pintadas[i] === 0);
    if (pendientes.length === casillas.length) {
      this.dibujarPendiente(bloque, brillo);
      return;
    }
    for (const i of casillas) {
      if (estado.pintadas[i] === 0) continue;
      const fondo = estado.dibujo.paleta[bloque.numero - 1]!;
      const casilla = { columna: i % ancho, fila: Math.floor(i / ancho), ancho: 1, alto: 1 };
      this.rellenar(casilla, this.bordes[bloque.numero - 1]!, fondo);
    }
    for (const trozo of agrupar(pendientes, estado.numeros, ancho, this.escalaBloques)) {
      this.dibujarPendiente(trozo, brillo);
    }
  }

  private dibujarPendiente(bloque: Bloque, brillo: number): void {
    const { ctx, densidad } = this;
    const { numero } = bloque;
    const [linea, fondo] = [this.lineas[numero - 1]!, this.grises[numero - 1]!];
    const { x0, x1, y0, y1 } = this.rellenar(bloque, linea, fondo, brillo);

    this.contornear(bloque);

    // Deja un pixel libre arriba y abajo: si la cifra se saliera, al redibujar quedarian restos.
    const letra = Math.min(
      densidad * tamanoLetra(numero, (x1 - x0) / densidad, (y1 - y0) / densidad),
      (y1 - y0 - 2) / ALTO_CIFRA,
    );
    ctx.font = `800 ${letra}px ${FUENTE}, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = this.colorNumero;
    const base = (y0 + y1 + letra * ALTO_CIFRA) / 2;
    // El ancho maximo estrecha las dos cifras que no caben.
    ctx.fillText(String(numero), (x0 + x1) / 2, base, (x1 - x0) * 0.86);
  }

  /** Traza por dentro los lados que dan a otro numero: al redibujar no quedan restos. */
  private contornear(bloque: Bloque): void {
    const { ctx, estado } = this;
    const { ancho, alto } = estado.dibujo;
    const grosor = this.grosorLinea();
    ctx.fillStyle = CONTORNO;
    for (const i of casillasDe(bloque, ancho)) {
      const [columna, fila] = [i % ancho, Math.floor(i / ancho)];
      const otro = (vecina: number) => estado.numeros[vecina] !== bloque.numero;
      const arriba = fila === 0 || otro(i - ancho);
      const abajo = fila === alto - 1 || otro(i + ancho);
      const izquierda = columna === 0 || otro(i - 1);
      const derecha = columna === ancho - 1 || otro(i + 1);
      if (!arriba && !abajo && !izquierda && !derecha) continue;
      const { x0, x1, y0, y1 } = this.medir({ columna, fila, ancho: 1, alto: 1 });
      if (arriba) ctx.fillRect(x0, y0, x1 - x0, grosor);
      if (abajo) ctx.fillRect(x0, y1 - grosor, x1 - x0, grosor);
      if (izquierda) ctx.fillRect(x0, y0, grosor, y1 - y0);
      if (derecha) ctx.fillRect(x1 - grosor, y0, grosor, y1 - y0);
    }
  }

  /** En casillas diminutas la linea va fina, para no quitarle sitio al numero. */
  private grosorLinea(): number {
    return this.vista.escala < 14 ? 1 : Math.max(1, Math.round(this.densidad / 2));
  }

  /** Bordes en pixeles enteros: las casillas vecinas encajan sin rendijas. */
  private medir({ columna, fila, ancho, alto }: Omit<Bloque, 'numero'>): Caja {
    const { vista, densidad } = this;
    return {
      x0: Math.round((vista.x + columna * vista.escala) * densidad),
      x1: Math.round((vista.x + (columna + ancho) * vista.escala) * densidad),
      y0: Math.round((vista.y + fila * vista.escala) * densidad),
      y1: Math.round((vista.y + (fila + alto) * vista.escala) * densidad),
    };
  }

  private rellenar(sitio: Omit<Bloque, 'numero'>, borde: string, fondo: string, brillo = 0): Caja {
    const { ctx } = this;
    const caja = this.medir(sitio);
    const { x0, x1, y0, y1 } = caja;
    const linea = this.grosorLinea();
    const [interiorX, interiorY] = [x1 - x0 - 2 * linea, y1 - y0 - 2 * linea];
    ctx.fillStyle = borde;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = fondo;
    ctx.fillRect(x0 + linea, y0 + linea, interiorX, interiorY);
    if (brillo > 0) {
      ctx.fillStyle = `rgba(${this.colorBrillo}, ${brillo})`;
      ctx.fillRect(x0 + linea, y0 + linea, interiorX, interiorY);
    }
    return caja;
  }
}
