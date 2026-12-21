import creditosMd from '../../CREDITOS.md?raw';
import { guardarAjustes, leerAjustes } from '../datos/ajustes';
import { hayAlmacenamiento } from '../datos/base';
import { leerCreditos } from '../logica/creditos';
import { cambiarSuma, crearSuma, esCorrecta } from '../logica/suma';
import { TEMAS, type Tema } from '../logica/temas';
import { estaInstalada } from '../pwa';
import { CONSEJO_IMAGENES, mostrarCrearDibujo } from './crearDibujo';
import { DibujosAdultos } from './dibujosAdultos';
import { ICONO_BORRAR_CIFRA } from './iconosAdultos';
import { crear, crearBoton, crearSeccion, Mensaje, mostrarPagina } from './piezas';
import { crearRespaldo } from './respaldoAdultos';
import { activarSonido } from './sonido';
import { aplicarTema } from './tema';

export interface OpcionesAdultos {
  /** Vuelve a la galeria, que recarga dibujos y progreso. */
  alSalir: () => void;
}

const CIFRAS_MAXIMAS = 3;

/** Pide resolver una suma y luego muestra la zona de adultos. */
export function mostrarAdultos(contenedor: HTMLElement, opciones: OpcionesAdultos): void {
  let suma = crearSuma();
  let respuesta = '';
  const { pantalla, cuerpo } = mostrarPagina(contenedor, 'Solo para adultos', opciones.alSalir);
  cuerpo.classList.add('suma');
  const operacion = crear('p', 'operacion');
  operacion.setAttribute('role', 'status');
  const mensaje = new Mensaje();

  function mostrar(): void {
    operacion.textContent = `${suma.a} + ${suma.b} = ${respuesta || '?'}`;
    entrar.disabled = respuesta === '';
  }

  function escribir(cifra: string): void {
    if (respuesta.length < CIFRAS_MAXIMAS) respuesta += cifra;
    mensaje.decir('');
    mostrar();
  }

  function borrar(): void {
    respuesta = respuesta.slice(0, -1);
    mostrar();
  }

  function revisar(): void {
    if (respuesta === '') return;
    if (esCorrecta(suma, respuesta)) {
      mostrarMenu(contenedor, opciones);
      return;
    }
    suma = cambiarSuma(suma);
    respuesta = '';
    mensaje.decir('No es el resultado. Prueba con esta otra suma.');
    mostrar();
  }

  // Teclado propio: el del sistema no se gira con la app cuando el dispositivo esta acostado.
  const teclado = crear('div', 'teclado');
  const crearCifra = (n: number): HTMLElement =>
    crearBoton(String(n), 'secundario', () => escribir(String(n)));
  const borrador = crearBoton('', 'secundario', borrar);
  borrador.setAttribute('aria-label', 'Borrar cifra');
  borrador.innerHTML = ICONO_BORRAR_CIFRA;
  const entrar = crearBoton('Entrar', 'principal', revisar);
  teclado.append(...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(crearCifra), borrador, crearCifra(0), entrar);
  pantalla.addEventListener('keydown', (evento) => {
    if (/^\d$/.test(evento.key)) escribir(evento.key);
    else if (evento.key === 'Backspace') borrar();
    else if (evento.key === 'Enter' && !(evento.target as Element).closest('button')) revisar();
  });

  cuerpo.append(
    crear('p', '', 'Resuelve la suma para entrar.'),
    operacion,
    mensaje.elemento,
    teclado,
  );
  mostrar();
}

/** `guardado` es el titulo del dibujo recien creado, si se viene de crearlo. */
function mostrarMenu(contenedor: HTMLElement, opciones: OpcionesAdultos, guardado = ''): void {
  const { pantalla, cuerpo } = mostrarPagina(contenedor, 'Zona de adultos', opciones.alSalir);
  const dibujos = new DibujosAdultos(pantalla);
  const sonido = crearSonido();
  const colores = crearColores();

  const alerta = crearAlertaAlmacenamiento();

  cuerpo.append(alerta);
  if (!estaInstalada()) cuerpo.append(crearGuiaInstalacion());
  cuerpo.append(
    crearNuevo(contenedor, opciones, guardado),
    dibujos.propios,
    colores.seccion,
    sonido.seccion,
    dibujos.empezados,
    crearRespaldo(pantalla, () => {
      void dibujos.refrescar();
      void sonido.refrescar();
      void colores.refrescar();
    }),
    crearAccesoGuiado(),
    crearCreditos(),
  );
  void sonido.refrescar();
  void colores.refrescar();
  // Leer los dibujos es la primera prueba real de que el almacenamiento sirve.
  void dibujos.refrescar().then(() => {
    alerta.hidden = hayAlmacenamiento();
  });
}

function crearLista(...textos: string[]): HTMLOListElement {
  const lista = crear('ol');
  lista.append(...textos.map((texto) => crear('li', '', texto)));
  return lista;
}

function crearAlertaAlmacenamiento(): HTMLElement {
  const alerta = crear(
    'p',
    'alerta',
    'No se está guardando el avance: el almacenamiento falló o está lleno. Se puede seguir ' +
      'jugando, pero lo pintado se perderá al cerrar. Libera espacio o sal del modo privado.',
  );
  alerta.setAttribute('role', 'alert');
  alerta.hidden = hayAlmacenamiento();
  return alerta;
}

function crearGuiaInstalacion(): HTMLElement {
  const seccion = crearSeccion(
    'Instala antes de jugar',
    crear(
      'p',
      '',
      'La app instalada guarda su avance aparte del navegador: lo que se pinte aquí no pasa ' +
        'a la app, y Safari puede borrarlo tras 7 días sin uso.',
    ),
    crearLista(
      'En iPhone o iPad, abre esta página en Safari.',
      'Toca Compartir, el cuadrado con una flecha hacia arriba.',
      'Elige «Añadir a pantalla de inicio» y toca «Añadir».',
      'Juega siempre desde el icono nuevo.',
    ),
    crear('p', 'nota', 'En Android: menú de Chrome › «Instalar app».'),
  );
  seccion.classList.add('destacada');
  return seccion;
}

function crearNuevo(
  contenedor: HTMLElement,
  opciones: OpcionesAdultos,
  guardado: string,
): HTMLElement {
  const mensaje = new Mensaje();
  if (guardado) mensaje.decir(`«${guardado}» quedó de primero en la galería.`, 'bien');
  const boton = crearBoton('Crear dibujo desde una imagen', 'principal', () =>
    mostrarCrearDibujo(contenedor, {
      alGuardar: (titulo) => mostrarMenu(contenedor, opciones, titulo),
      alCancelar: () => mostrarMenu(contenedor, opciones),
    }),
  );
  return crearSeccion(
    'Nuevo dibujo',
    mensaje.elemento,
    boton,
    crear('p', 'consejo', CONSEJO_IMAGENES),
  );
}

function crearColores(): { seccion: HTMLElement; refrescar: () => Promise<void> } {
  const botones = new Map<Tema, HTMLElement>();
  const mostrar = (tema: Tema): void => {
    botones.forEach((boton, id) => boton.setAttribute('aria-pressed', String(id === tema)));
    aplicarTema(tema);
  };
  const grupo = crear('div', 'temas');
  for (const { id, nombre } of TEMAS) {
    const boton = crearBoton(nombre, 'tema', () => {
      mostrar(id);
      void guardarAjustes({ tema: id });
    });
    boton.dataset['tema'] = id;
    const muestra = crear('span', 'muestra');
    for (const variable of ['--principal', '--acento', '--avance']) {
      const color = crear('i');
      color.style.background = `var(${variable})`;
      muestra.append(color);
    }
    boton.prepend(muestra);
    botones.set(id, boton);
    grupo.append(boton);
  }
  return {
    seccion: crearSeccion('Colores', grupo),
    refrescar: async () => mostrar((await leerAjustes()).tema),
  };
}

function crearSonido(): { seccion: HTMLElement; refrescar: () => Promise<void> } {
  const mensaje = new Mensaje();
  const mostrar = (sonido: boolean): void => {
    boton.setAttribute('aria-checked', String(sonido));
    activarSonido(sonido);
  };
  const boton = crearBoton('Sonidos', 'interruptor', () => {
    const sonido = boton.getAttribute('aria-checked') !== 'true';
    mostrar(sonido);
    guardarAjustes({ sonido }).catch((error: unknown) => {
      console.warn(error);
      mensaje.decir('No se pudo guardar: el cambio dura hasta cerrar la app.');
    });
  });
  boton.setAttribute('role', 'switch');
  return {
    seccion: crearSeccion('Sonido', boton, mensaje.elemento),
    refrescar: async () => mostrar((await leerAjustes()).sonido),
  };
}

function crearAccesoGuiado(): HTMLElement {
  return crearSeccion(
    'Para que no salga del juego',
    crear('p', '', 'En iPhone o iPad, usa Acceso guiado:'),
    crearLista(
      'Actívalo en Ajustes › Accesibilidad › Acceso guiado.',
      'Abre el juego y pulsa tres veces el botón lateral (o el de inicio, si lo tiene).',
      'Toca «Iniciar». Para terminar, púlsalo tres veces otra vez.',
    ),
  );
}

function crearCreditos(): HTMLElement {
  const lista = crear('ul', 'creditos');
  for (const [recurso = '', ...detalles] of leerCreditos(creditosMd)) {
    const elemento = crear('li');
    const visibles = detalles.filter((detalle) => detalle && detalle !== '—');
    elemento.append(crear('strong', '', recurso), crear('span', '', visibles.join(' · ')));
    lista.append(elemento);
  }
  return crearSeccion('Créditos', lista);
}
