import { listarIncluidos } from '../datos/catalogo';
import { borrarPropio, listarPropios } from '../datos/dibujosPropios';
import {
  borrarProgreso,
  borrarTodoProgreso,
  leerTodoProgreso,
  type Progreso,
} from '../datos/progreso';
import type { Dibujo } from '../logica/dibujo';
import { confirmar, crear, crearBoton, crearSeccion, Mensaje, type Pregunta } from './piezas';
import { crearMiniatura } from './vistaDibujo';

/** Dibujos propios y dibujos empezados: borrar uno puede cambiar las dos listas. */
export class DibujosAdultos {
  private readonly listaPropios = crear('ul', 'dibujos');
  private readonly listaEmpezados = crear('ul', 'dibujos');
  private readonly mensajePropios = new Mensaje();
  private readonly mensajeEmpezados = new Mensaje();
  private readonly reiniciarTodos = crearBoton('Reiniciar todos', 'peligro', () =>
    this.ejecutar(
      this.mensajeEmpezados,
      {
        titulo: '¿Reiniciar todos los dibujos?',
        texto: 'Se borrará todo lo pintado; los dibujos se conservan. No se puede deshacer.',
        aceptar: 'Reiniciar todos',
      },
      borrarTodoProgreso,
      'Todos los dibujos quedaron sin pintar.',
    ),
  );
  readonly propios = crearSeccion('Tus dibujos', this.mensajePropios.elemento, this.listaPropios);
  readonly empezados = crearSeccion(
    'Volver a empezar',
    this.mensajeEmpezados.elemento,
    this.listaEmpezados,
    this.reiniciarTodos,
  );

  constructor(private readonly pantalla: HTMLElement) {
    this.reiniciarTodos.hidden = true;
  }

  async refrescar(): Promise<void> {
    // Si algo no carga, el resto de la zona de adultos sigue sirviendo.
    const [propios, incluidos, progresos] = await Promise.all([
      listarPropios().catch((): Dibujo[] => []),
      listarIncluidos().catch((): Dibujo[] => []),
      leerTodoProgreso().catch(() => new Map<string, Progreso>()),
    ]);
    const empezados = [...propios, ...incluidos].filter(({ id }) => progresos.has(id));
    llenar(this.listaPropios, propios, 'Todavía no has creado ninguno.', (d) => this.borrar(d));
    llenar(this.listaEmpezados, empezados, 'No hay dibujos empezados.', (d) => this.reiniciar(d));
    this.reiniciarTodos.hidden = progresos.size === 0;
  }

  private borrar({ id, titulo }: Dibujo): HTMLElement {
    const boton = crearBoton('Borrar', 'secundario', () =>
      this.ejecutar(
        this.mensajePropios,
        {
          titulo: `¿Borrar «${titulo}»?`,
          texto: 'Se borrará el dibujo con lo que tenga pintado. No se puede deshacer.',
          aceptar: 'Borrar',
        },
        () => borrarPropio(id),
        `«${titulo}» se borró.`,
      ),
    );
    boton.setAttribute('aria-label', `Borrar ${titulo}`);
    return boton;
  }

  private reiniciar({ id, titulo }: Dibujo): HTMLElement {
    const boton = crearBoton('Reiniciar', 'secundario', () =>
      this.ejecutar(
        this.mensajeEmpezados,
        {
          titulo: `¿Reiniciar «${titulo}»?`,
          texto: 'Se borrará lo pintado y quedará como nuevo. No se puede deshacer.',
          aceptar: 'Reiniciar',
        },
        () => borrarProgreso(id),
        `«${titulo}» quedó sin pintar.`,
      ),
    );
    boton.setAttribute('aria-label', `Reiniciar ${titulo}`);
    return boton;
  }

  private async ejecutar(
    mensaje: Mensaje,
    pregunta: Omit<Pregunta, 'peligro'>,
    accion: () => Promise<void>,
    hecho: string,
  ): Promise<void> {
    if (!(await confirmar(this.pantalla, { ...pregunta, peligro: true }))) return;
    try {
      await accion();
      mensaje.decir(hecho, 'bien');
    } catch (error) {
      console.warn(error);
      mensaje.decir('No se pudo completar. Inténtalo otra vez.');
    }
    await this.refrescar();
  }
}

function llenar(
  lista: HTMLElement,
  dibujos: Dibujo[],
  vacio: string,
  crearAccion: (dibujo: Dibujo) => HTMLElement,
): void {
  const elementos = dibujos.map((dibujo) => {
    const elemento = crear('li');
    const titulo = crear('span', 'titulo', dibujo.titulo);
    elemento.append(crearMiniatura(dibujo), titulo, crearAccion(dibujo));
    return elemento;
  });
  lista.replaceChildren(...(elementos.length > 0 ? elementos : [crear('li', 'nota', vacio)]));
}
