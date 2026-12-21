import { textoSobre } from '../logica/colores';
import { disenarPaleta, medirBotones } from '../logica/paleta';
import {
  buscarPendientes,
  calcularAvance,
  llenadoAnillo,
  type EstadoPintura,
} from '../logica/pintar';

/** Con mas puntos que estos, la cantidad ya no se reconoce de un vistazo. */
const PUNTOS_MAXIMOS = 10;

const ANILLO = `
  <svg class="anillo" viewBox="0 0 100 100" aria-hidden="true">
    <circle class="pista" cx="50" cy="50" r="46" />
    <circle class="avance" cx="50" cy="50" r="46" pathLength="100" transform="rotate(-90 50 50)" />
  </svg>`;

/** Paleta de numeros, cada uno con su anillo de avance. */
export class Botones {
  readonly elemento = document.createElement('div');
  private readonly botones = new Map<number, HTMLButtonElement>();
  private enTrazo = false;

  constructor(private readonly estado: EstadoPintura) {
    this.elemento.className = 'paleta';
    estado.dibujo.paleta.forEach((color, i) => {
      if (buscarPendientes(estado, i + 1).length === 0) return;
      const boton = this.crearBoton(i + 1, color);
      this.botones.set(i + 1, boton);
      this.elemento.append(boton);
      this.actualizar(i + 1);
    });
  }

  /** El espacio se reserva para todos los numeros: al irse botones, el dibujo no se mueve. */
  acomodarEn(largo: number, fondo: number): void {
    const total = this.estado.dibujo.paleta.length;
    const { tamano, porFila, filas } = disenarPaleta(total, largo, fondo);
    this.elemento.style.width = `${medirBotones(porFila, tamano)}px`;
    this.elemento.style.height = `${medirBotones(filas, tamano)}px`;
    this.elemento.style.fontSize = `${tamano}px`;
  }

  actualizar(numero: number): void {
    const boton = this.botones.get(numero);
    if (!boton) return;
    const llenado = llenadoAnillo(calcularAvance(this.estado, numero)) * 100;
    boton.querySelector('.avance')!.setAttribute('stroke-dasharray', `${llenado} 100`);
    const faltan = buscarPendientes(this.estado, numero).length;
    boton.setAttribute('aria-label', `Número ${numero}, faltan ${faltan}`);
  }

  elegir(numero: number | null): void {
    this.botones.forEach((boton, n) => boton.setAttribute('aria-pressed', String(n === numero)));
  }

  brillar(numero: number | null): void {
    this.botones.forEach((boton, n) => boton.classList.toggle('brilla', n === numero));
  }

  /** Despide el boton; su lugar se libera al terminar la animacion y levantar el dedo. */
  completar(numero: number): void {
    const boton = this.botones.get(numero);
    if (!boton) return;
    this.botones.delete(numero);
    boton.disabled = true;
    boton.removeAttribute('data-numero');
    boton.classList.remove('brilla');
    boton.classList.add('completo');
    boton.addEventListener('animationend', () => {
      boton.classList.add('despedido');
      this.liberar();
    });
  }

  cambiarTrazo(enTrazo: boolean): void {
    this.enTrazo = enTrazo;
    this.liberar();
  }

  private liberar(): void {
    if (this.enTrazo) return;
    this.elemento.querySelectorAll('.despedido').forEach((boton) => boton.remove());
  }

  private crearBoton(numero: number, color: string): HTMLButtonElement {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'numero';
    boton.dataset['numero'] = String(numero);
    boton.setAttribute('aria-pressed', 'false');
    boton.innerHTML = `${ANILLO}<span class="cara"><span class="cifra"></span></span>`;

    const cara = boton.querySelector<HTMLElement>('.cara')!;
    cara.style.backgroundColor = color;
    cara.style.color = textoSobre(color);
    cara.querySelector('.cifra')!.textContent = String(numero);
    if (numero <= PUNTOS_MAXIMOS) {
      const puntos = document.createElement('span');
      puntos.className = 'puntos';
      for (let i = 0; i < numero; i++) puntos.append(document.createElement('i'));
      cara.append(puntos);
    }
    return boton;
  }
}
