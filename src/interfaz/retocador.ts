import { textoSobre } from '../logica/colores';
import type { Dibujo } from '../logica/dibujo';
import { caracterANumero } from '../logica/numeros';
import { ubicarEnCaja } from '../logica/orientacion';
import { borrarZona, cambiarColorZona, obtenerZona, unirZona } from '../logica/retocar';
import { giroActual } from './orientacion';
import { crear, crearBoton, Mensaje } from './piezas';
import { dibujarVista } from './vistaDibujo';

const PISTA = 'Toca una parte del dibujo para cambiarla.';

type Casilla = { x: number; y: number };

/** Dibujo grande: se toca una zona para cambiarle el color, unirla a la vecina o borrarla. */
export class Retocador {
  readonly elemento = crear('div', 'retocador');
  private readonly historial: Dibujo[] = [];
  /** Casilla tocada: identifica la zona aunque un cambio vuelva a numerar los colores. */
  private tocada: Casilla | null = null;
  private readonly lienzo = crear('canvas');
  private readonly visor = crear('div', 'visor');
  private readonly colores = crear('div', 'colores');
  private readonly mensaje = new Mensaje();
  private readonly deshacer = crearBoton('Deshacer', 'secundario', () => this.volverAtras());
  private readonly unir = crearBoton('Unir a la vecina', 'secundario', () =>
    this.cambiar(({ x, y }) => unirZona(this.dibujo, x, y)),
  );
  private readonly borrar = crearBoton('Borrar zona', 'secundario', () =>
    this.cambiar(({ x, y }) => borrarZona(this.dibujo, x, y)),
  );
  private verNumeros = false;

  constructor(public dibujo: Dibujo) {
    this.lienzo.setAttribute('role', 'img');
    this.lienzo.setAttribute('aria-label', 'Dibujo para retocar');
    this.lienzo.addEventListener('click', (evento) => this.tocar(evento));
    this.visor.append(this.lienzo);
    this.colores.setAttribute('role', 'group');
    this.colores.setAttribute('aria-label', 'Cambiar el color de la zona');

    const vista = crear('div', 'acciones');
    vista.append(
      crearAlternador('Ver números', (activo) => {
        this.verNumeros = activo;
        this.pintar();
      }),
      crearAlternador('Ampliar', (activo) => this.visor.classList.toggle('ampliado', activo)),
    );
    const cambios = crear('div', 'acciones');
    cambios.append(this.unir, this.borrar, this.deshacer);
    this.elemento.append(vista, this.visor, this.mensaje.elemento, this.colores, cambios);
    this.actualizar(PISTA);
  }

  get hayCambios(): boolean {
    return this.historial.length > 0;
  }

  private tocar(evento: MouseEvent): void {
    const giro = giroActual();
    const caja = this.lienzo.getBoundingClientRect();
    const punto = ubicarEnCaja({ x: evento.clientX, y: evento.clientY }, caja, giro);
    const lado = (giro === 0 ? caja.width : caja.height) / this.dibujo.ancho;
    this.tocada = { x: Math.floor(punto.x / lado), y: Math.floor(punto.y / lado) };
    const hay = this.casillasElegidas().length > 0;
    this.actualizar(hay ? 'Cámbiale el color, únela a la vecina o bórrala.' : PISTA);
  }

  private casillasElegidas(): number[] {
    if (!this.tocada) return [];
    const { x, y } = this.tocada;
    const { ancho, alto } = this.dibujo;
    if (x < 0 || y < 0 || x >= ancho || y >= alto) return [];
    return obtenerZona(this.dibujo, x, y);
  }

  private cambiar(operacion: (casilla: Casilla) => Dibujo): void {
    if (!this.tocada) return;
    try {
      const nuevo = operacion(this.tocada);
      this.historial.push(this.dibujo);
      this.dibujo = nuevo;
      this.actualizar('Listo. Si no te gusta, toca «Deshacer».');
    } catch (error) {
      this.mensaje.decir(error instanceof Error ? error.message : String(error));
    }
  }

  private volverAtras(): void {
    const anterior = this.historial.pop();
    if (!anterior) return;
    this.dibujo = anterior;
    this.actualizar('Se deshizo el último cambio.');
  }

  private pintar(): void {
    const { ancho, alto } = this.dibujo;
    const modo = this.verNumeros ? 'numerado' : 'pintado';
    dibujarVista(this.lienzo, this.dibujo, modo, 1440, this.casillasElegidas());
    this.visor.style.setProperty('--proporcion', String(ancho / alto));
  }

  private actualizar(texto: string): void {
    if (this.casillasElegidas().length === 0) this.tocada = null;
    this.pintar();
    this.mensaje.decir(texto, 'bien');
    this.unir.disabled = this.borrar.disabled = !this.tocada;
    this.deshacer.disabled = !this.hayCambios;

    const { paleta, filas } = this.dibujo;
    const actual = this.tocada ? caracterANumero(filas[this.tocada.y]![this.tocada.x]!) : 0;
    this.colores.replaceChildren(
      ...paleta.map((color, i) => {
        const numero = i + 1;
        const boton = crearBoton(String(numero), 'color', () =>
          this.cambiar(({ x, y }) => cambiarColorZona(this.dibujo, x, y, numero)),
        );
        boton.style.backgroundColor = color;
        boton.style.color = textoSobre(color);
        boton.setAttribute('aria-label', `Color ${numero}`);
        boton.setAttribute('aria-pressed', String(numero === actual));
        boton.disabled = !this.tocada || numero === actual;
        return boton;
      }),
    );
  }
}

function crearAlternador(texto: string, alCambiar: (activo: boolean) => void): HTMLButtonElement {
  const boton = crearBoton(texto, 'secundario', () => {
    const activo = boton.getAttribute('aria-pressed') !== 'true';
    boton.setAttribute('aria-pressed', String(activo));
    alCambiar(activo);
  });
  boton.setAttribute('aria-pressed', 'false');
  return boton;
}
