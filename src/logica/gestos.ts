import type { Punto } from './geometria';

export type Accion =
  | { tipo: 'trazo'; desde: Punto; hasta: Punto }
  | { tipo: 'finTrazo' }
  | { tipo: 'pellizco'; antes: [Punto, Punto]; ahora: [Punto, Punto] };

/**
 * Un dedo pinta y dos dedos mueven o amplian. Tras un pellizco, el dedo que queda
 * no hace nada hasta levantarse. Un dedo apoyado en los botones no cuenta para el pellizco.
 */
export class Gestos {
  private modo: 'libre' | 'trazo' | 'pellizco' | 'espera' = 'libre';
  private readonly dedos = new Map<number, Punto>();
  private trazo = { id: -1, ultimo: { x: 0, y: 0 }, desdeBotones: false };
  private par: [number, number] = [-1, -1];

  abajo(id: number, punto: Punto, enLienzo: boolean): Accion[] {
    if (!enLienzo) return this.modo === 'libre' ? this.empezarTrazo(id, punto, true) : [];

    this.dedos.set(id, punto);
    if (this.modo === 'trazo' && this.trazo.desdeBotones) {
      return [{ tipo: 'finTrazo' }, ...this.empezarTrazo(id, punto, false)];
    }
    if (this.modo === 'libre') return this.empezarTrazo(id, punto, false);
    if (this.dedos.size === 2) {
      const acciones: Accion[] = this.modo === 'trazo' ? [{ tipo: 'finTrazo' }] : [];
      this.modo = 'pellizco';
      this.par = [...this.dedos.keys()] as [number, number];
      return acciones;
    }
    return [];
  }

  mover(id: number, punto: Punto): Accion[] {
    if (this.modo === 'trazo' && id === this.trazo.id) {
      const desde = this.trazo.ultimo;
      this.trazo.ultimo = punto;
      if (this.dedos.has(id)) this.dedos.set(id, punto);
      return [{ tipo: 'trazo', desde, hasta: punto }];
    }
    if (!this.dedos.has(id)) return [];
    const antes = this.puntosDelPar();
    this.dedos.set(id, punto);
    if (this.modo !== 'pellizco' || !this.par.includes(id)) return [];
    return [{ tipo: 'pellizco', antes, ahora: this.puntosDelPar() }];
  }

  arriba(id: number): Accion[] {
    this.dedos.delete(id);
    if (this.modo === 'trazo' && id === this.trazo.id) {
      this.modo = 'libre';
      return [{ tipo: 'finTrazo' }];
    }
    if (this.modo === 'pellizco' && this.par.includes(id)) this.modo = 'espera';
    if (this.modo === 'espera' && this.dedos.size === 0) this.modo = 'libre';
    return [];
  }

  private empezarTrazo(id: number, punto: Punto, desdeBotones: boolean): Accion[] {
    this.modo = 'trazo';
    this.trazo = { id, ultimo: punto, desdeBotones };
    return [{ tipo: 'trazo', desde: punto, hasta: punto }];
  }

  private puntosDelPar(): [Punto, Punto] {
    const cero = { x: 0, y: 0 };
    return [this.dedos.get(this.par[0]) ?? cero, this.dedos.get(this.par[1]) ?? cero];
  }
}
