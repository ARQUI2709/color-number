import type { PixelesRGBA, Recorte } from '../logica/convertir';
import type { Punto } from '../logica/geometria';
import { ubicarEnCaja } from '../logica/orientacion';
import { arrastrarRecorte, type Agarre } from '../logica/recorte';
import { aCanvas } from './imagen';
import { giroActual } from './orientacion';
import { crear } from './piezas';

/** Menor lado en pantalla: las cuatro esquinas siguen separadas y queda centro para mover. */
const LADO_MINIMO_PX = 72;
const ALTO_MAXIMO_PX = 320;
/** Parte de la pantalla: siempre queda por donde desplazar la pagina. */
const PARTE_ALTO = 0.4;

const AGARRES: [Agarre, string][] = [
  ['mover', 'Mover el recorte'],
  ['no', 'Esquina superior izquierda'],
  ['ne', 'Esquina superior derecha'],
  ['so', 'Esquina inferior izquierda'],
  ['se', 'Esquina inferior derecha'],
];

const FLECHAS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Imagen con un marco que se mueve y se ajusta por las esquinas. */
export class Recortador {
  readonly elemento = crear('div', 'recortador');
  recorte: Recorte;
  private readonly foto = crear('div', 'foto');
  private readonly hueco = crear('div', 'hueco');
  private readonly marco = crear('div', 'marco');
  private escala = 1;
  /** Uno solo a la vez: un segundo dedo en otra esquina se ignora. */
  private arrastre: { id: number; desde: Punto; inicial: Recorte } | null = null;

  constructor(
    private readonly pixeles: PixelesRGBA,
    recorte: Recorte | undefined,
    private readonly alCambiar: () => void,
  ) {
    this.recorte = recorte ?? { x: 0, y: 0, ancho: pixeles.ancho, alto: pixeles.alto };
    const sombra = crear('div', 'sombra');
    sombra.append(this.hueco);
    for (const [agarre, nombre] of AGARRES) this.marco.append(this.crearAgarre(agarre, nombre));
    this.foto.append(aCanvas(pixeles), sombra, this.marco);
    this.elemento.append(this.foto);
    // Safari en iOS ignora parte de touch-action: sin esto la pagina se mueve al recortar.
    this.marco.addEventListener('touchmove', (evento) => evento.preventDefault(), {
      passive: false,
    });
    new ResizeObserver(() => this.acomodar()).observe(this.elemento);
  }

  private acomodar(): void {
    const { ancho, alto } = this.pixeles;
    const pantalla = this.elemento.closest('.adultos')?.clientHeight ?? 0;
    const altoMaximo = Math.min(ALTO_MAXIMO_PX, pantalla * PARTE_ALTO);
    const { paddingLeft, paddingRight } = getComputedStyle(this.elemento);
    const libre = this.elemento.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    this.escala = Math.min(libre / ancho, altoMaximo / alto);
    this.foto.style.width = `${ancho * this.escala}px`;
    this.foto.style.height = `${alto * this.escala}px`;
    this.mostrar();
  }

  private mostrar(): void {
    const { x, y, ancho, alto } = this.recorte;
    for (const { style } of [this.hueco, this.marco]) {
      style.left = `${x * this.escala}px`;
      style.top = `${y * this.escala}px`;
      style.width = `${ancho * this.escala}px`;
      style.height = `${alto * this.escala}px`;
    }
  }

  private mover(inicial: Recorte, agarre: Agarre, dx: number, dy: number): void {
    const minimo = Math.ceil(LADO_MINIMO_PX / this.escala);
    this.recorte = arrastrarRecorte(inicial, agarre, dx, dy, this.pixeles, minimo);
    this.mostrar();
  }

  private crearAgarre(agarre: Agarre, nombre: string): HTMLButtonElement {
    const boton = crear('button', `agarre ${agarre}`);
    boton.type = 'button';
    boton.setAttribute('aria-label', `${nombre}: arrastra o usa las flechas`);

    const ubicar = (evento: PointerEvent): Punto =>
      ubicarEnCaja(
        { x: evento.clientX, y: evento.clientY },
        this.foto.getBoundingClientRect(),
        giroActual(),
      );
    boton.addEventListener('pointerdown', (evento) => {
      if (evento.button !== 0 || this.arrastre) return;
      boton.setPointerCapture(evento.pointerId);
      this.arrastre = { id: evento.pointerId, desde: ubicar(evento), inicial: this.recorte };
    });
    boton.addEventListener('pointermove', (evento) => {
      const { arrastre } = this;
      if (arrastre?.id !== evento.pointerId) return;
      const punto = ubicar(evento);
      const dx = (punto.x - arrastre.desde.x) / this.escala;
      const dy = (punto.y - arrastre.desde.y) / this.escala;
      this.mover(arrastre.inicial, agarre, dx, dy);
    });
    for (const tipo of ['pointerup', 'pointercancel'] as const) {
      boton.addEventListener(tipo, (evento) => {
        const { arrastre } = this;
        if (arrastre?.id !== evento.pointerId) return;
        const cambio = arrastre.inicial !== this.recorte;
        this.arrastre = null;
        if (cambio) this.alCambiar();
      });
    }
    boton.addEventListener('keydown', (evento) => {
      const flecha = FLECHAS[evento.key];
      if (!flecha) return;
      evento.preventDefault();
      const paso = Math.max(1, Math.round(8 / this.escala));
      this.mover(this.recorte, agarre, flecha[0] * paso, flecha[1] * paso);
      this.alCambiar();
    });
    return boton;
  }
}
