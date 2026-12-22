import { guardarPropio } from '../datos/dibujosPropios';
import type { Conversion, PixelesRGBA, Recorte } from '../logica/convertir';
import type { Dificultad } from '../logica/dibujo';
import { convertirEnFondo } from './conversion';
import { FORMATOS_IMAGEN, leerImagen } from './imagen';
import { confirmar, crear, crearBoton, Mensaje, mostrarPagina } from './piezas';
import { Recortador } from './recortador';
import { Retocador } from './retocador';
import { dibujarVista } from './vistaDibujo';

export const CONSEJO_IMAGENES =
  'Funcionan mejor las imágenes con una sola figura, fondo liso, colores planos y contorno claro. ' +
  'Las fotos reales suelen salir confusas.';

const TITULO_INICIAL = 'Mi dibujo';

const NIVELES: [Dificultad, string][] = [
  ['facil', 'Fácil'],
  ['medio', 'Medio'],
  ['dificil', 'Difícil'],
];

/** Agrupa cambios seguidos para no convertir a cada paso. */
const ESPERA_CONVERSION_MS = 120;

export interface OpcionesCrear {
  alGuardar: (titulo: string) => void;
  alCancelar: () => void;
}

interface Ajuste {
  /** Uno por imagen: si guardar falla y se reintenta, no queda repetido. */
  id: string;
  pixeles: PixelesRGBA;
  recorte?: Recorte;
  dificultad: Dificultad;
  /** Sin indicar, lo decide el convertidor: se quita salvo en fotos. */
  quitarFondo?: boolean;
}

function crearId(): string {
  const azar = Math.floor(Math.random() * 36 ** 4).toString(36);
  return `propio-${Date.now().toString(36)}-${azar}`;
}

/** Tres pasos: elegir la imagen, ajustarla y retocar. La imagen nunca sale del dispositivo. */
export function mostrarCrearDibujo(contenedor: HTMLElement, opciones: OpcionesCrear): void {
  elegirImagen();

  function elegirImagen(): void {
    const { pantalla, cuerpo } = mostrarPagina(contenedor, 'Nuevo dibujo', opciones.alCancelar);
    const mensaje = new Mensaje();
    let intento = 0;

    async function abrir(archivo: Blob): Promise<void> {
      const propio = ++intento;
      mensaje.decir('Abriendo la imagen…', 'bien');
      try {
        const pixeles = await leerImagen(archivo);
        if (propio !== intento || !pantalla.isConnected) return;
        ajustar({ id: crearId(), pixeles, dificultad: 'facil' });
      } catch (error) {
        if (propio === intento) mensaje.decir((error as Error).message);
      }
    }

    async function pegar(): Promise<void> {
      try {
        for (const elemento of await navigator.clipboard.read()) {
          const tipo = elemento.types.find((t) => t.startsWith('image/'));
          if (tipo) return await abrir(await elemento.getType(tipo));
        }
        mensaje.decir('No hay ninguna imagen copiada. Cópiala primero y vuelve aquí.');
      } catch {
        mensaje.decir('No se pudo pegar. Guarda la imagen en Fotos y elígela desde ahí.');
      }
    }

    const selector = crear('input');
    selector.type = 'file';
    selector.accept = FORMATOS_IMAGEN;
    selector.hidden = true;
    selector.addEventListener('change', () => {
      const archivo = selector.files?.[0];
      if (archivo) void abrir(archivo);
      // Asi se puede volver a elegir el mismo archivo.
      selector.value = '';
    });

    const acciones = crear('div', 'acciones columna');
    acciones.append(crearBoton('Elegir imagen', 'principal', () => selector.click()));
    if ('clipboard' in navigator && 'read' in navigator.clipboard) {
      acciones.append(crearBoton('Pegar imagen copiada', 'secundario', () => void pegar()));
    }
    pantalla.addEventListener('paste', (evento) => {
      const archivos = [...(evento.clipboardData?.files ?? [])];
      const archivo = archivos.find(({ type }) => type.startsWith('image/'));
      if (archivo) void abrir(archivo);
    });

    const pasos = crear('ol');
    for (const paso of [
      'Busca una imagen en el navegador, por ejemplo «dinosaurio dibujo fondo blanco».',
      'Guárdala en Fotos o cópiala.',
      'Elígela aquí.',
    ]) {
      pasos.append(crear('li', '', paso));
    }
    cuerpo.append(
      pasos,
      acciones,
      selector,
      mensaje.elemento,
      crear('p', 'consejo', CONSEJO_IMAGENES),
      crear('p', 'nota', 'La imagen no sale de este dispositivo. Solo se guarda el dibujo.'),
    );
  }

  function ajustar(ajuste: Ajuste): void {
    const { cuerpo, pantalla } = mostrarPagina(contenedor, 'Ajustar', () => void salir());
    let conversion: Conversion | null = null;
    let espera = 0;
    let cancelar = (): void => undefined;

    async function salir(): Promise<void> {
      const si = await confirmar(pantalla, {
        titulo: '¿Salir sin guardar?',
        texto: 'Se perderá el dibujo que estás creando.',
        aceptar: 'Salir',
        peligro: true,
      });
      if (!si) return;
      detener();
      opciones.alCancelar();
    }

    const recortador = new Recortador(ajuste.pixeles, ajuste.recorte, () => {
      ajuste.recorte = recortador.recorte;
      convertir();
    });

    const niveles = crear('div', 'niveles');
    niveles.setAttribute('role', 'group');
    niveles.setAttribute('aria-label', 'Tamaño');
    const botonesNivel = NIVELES.map(([nivel, nombre]) => {
      const boton = crearBoton(nombre, 'secundario', () => {
        ajuste.dificultad = nivel;
        marcarNivel();
        convertir();
      });
      niveles.append(boton);
      return [nivel, boton] as const;
    });
    function marcarNivel(): void {
      for (const [nivel, boton] of botonesNivel) {
        boton.setAttribute('aria-pressed', String(nivel === ajuste.dificultad));
      }
    }
    marcarNivel();

    const fondo = crear('label', 'opcion', 'Quitar el fondo');
    const casilla = crear('input');
    casilla.type = 'checkbox';
    casilla.checked = ajuste.quitarFondo ?? true;
    casilla.addEventListener('change', () => {
      ajuste.quitarFondo = casilla.checked;
      convertir();
    });
    fondo.prepend(casilla);

    const vistas = crear('div', 'vistas');
    const lienzos = (['pintado', 'numerado'] as const).map((modo) => {
      const figura = crear('figure');
      const lienzo = crear('canvas');
      figura.append(lienzo, crear('figcaption', '', modo === 'pintado' ? 'Pintado' : 'Numerado'));
      vistas.append(figura);
      return [modo, lienzo] as const;
    });

    const mensaje = new Mensaje();
    const avisos = crear('ul', 'avisos');
    const seguir = crearBoton('Seguir', 'principal', () => {
      if (conversion) retocar(ajuste, conversion);
    });
    const otra = crearBoton('Elegir otra imagen', 'secundario', () => {
      detener();
      elegirImagen();
    });
    const acciones = crear('div', 'acciones columna');
    acciones.append(seguir, otra);

    function detener(): void {
      clearTimeout(espera);
      cancelar();
    }

    function convertir(): void {
      detener();
      conversion = null;
      seguir.disabled = true;
      vistas.setAttribute('aria-busy', 'true');
      avisos.replaceChildren();
      mensaje.decir('Convirtiendo…', 'bien');
      espera = window.setTimeout(() => {
        const { id, pixeles, recorte, dificultad, quitarFondo } = ajuste;
        cancelar = convertirEnFondo(
          pixeles,
          {
            id,
            titulo: TITULO_INICIAL,
            tema: 'propios',
            dificultad,
            credito: { autor: '', licencia: 'Uso personal', url: '' },
            quitarFondo,
            recorte,
          },
          mostrarResultado,
          (texto) => {
            vistas.removeAttribute('aria-busy');
            vistas.hidden = true;
            mensaje.decir(texto);
          },
        );
      }, ESPERA_CONVERSION_MS);
    }

    function mostrarResultado(resultado: Conversion): void {
      conversion = resultado;
      vistas.removeAttribute('aria-busy');
      vistas.hidden = false;
      for (const [modo, lienzo] of lienzos) dibujarVista(lienzo, resultado.dibujo, modo, 960);
      const { ancho, alto, paleta } = resultado.dibujo;
      mensaje.decir(`${ancho} × ${alto} casillas y ${paleta.length} colores.`, 'bien');
      avisos.replaceChildren(...resultado.avisos.map((aviso) => crear('li', '', aviso)));
      casilla.checked = resultado.fondoQuitado;
      seguir.disabled = false;
    }

    cuerpo.append(
      crear('p', 'nota', 'Arrastra las esquinas para dejar solo la figura.'),
      recortador.elemento,
      niveles,
      fondo,
      vistas,
      mensaje.elemento,
      avisos,
      acciones,
    );
    convertir();
  }

  function retocar(ajuste: Ajuste, conversion: Conversion): void {
    const { cuerpo, pantalla } = mostrarPagina(
      contenedor,
      'Retocar y guardar',
      () => void volver(),
    );
    const retocador = new Retocador(conversion.dibujo);

    async function volver(): Promise<void> {
      const si =
        !retocador.hayCambios ||
        (await confirmar(pantalla, {
          titulo: '¿Volver a ajustar?',
          texto: 'Se perderán los retoques que hiciste.',
          aceptar: 'Volver',
          peligro: true,
        }));
      if (si) ajustar(ajuste);
    }

    const etiqueta = crear('label', 'campo', 'Título (opcional)');
    const titulo = crear('input');
    titulo.type = 'text';
    titulo.maxLength = 40;
    titulo.autocomplete = 'off';
    titulo.placeholder = TITULO_INICIAL;
    etiqueta.append(titulo);

    const mensaje = new Mensaje();
    const guardar = crearBoton('Guardar', 'principal', () => void alGuardar());
    async function alGuardar(): Promise<void> {
      const nombre = titulo.value.trim() || TITULO_INICIAL;
      // Mientras guarda no se puede tocar nada: lo guardado es lo que se ve.
      pantalla.inert = true;
      mensaje.decir('Guardando…', 'bien');
      try {
        await guardarPropio({ ...retocador.dibujo, id: ajuste.id, titulo: nombre });
        opciones.alGuardar(nombre);
      } catch (error) {
        console.warn(error);
        pantalla.inert = false;
        mensaje.decir(
          'No se pudo guardar. Tu dibujo sigue aquí: libera espacio en el dispositivo o ' +
            'sal del modo privado e inténtalo otra vez.',
        );
      }
    }

    const acciones = crear('div', 'acciones columna');
    acciones.append(guardar);
    cuerpo.append(retocador.elemento, etiqueta, mensaje.elemento, acciones);
  }
}
