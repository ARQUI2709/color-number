/** Un trazo rapido pinta muchas casillas por segundo: mas seguido que esto, satura. */
const PAUSA_PINTADA_S = 0.07;

const VOLUMEN = 0.5;
/** Escala pentatonica en Hz: cualquier combinacion suena bien. */
const ESCALA = [523.25, 587.33, 659.25, 783.99, 880];

let activo = false;
let escuchando = false;
let audio: { contexto: AudioContext; salida: GainNode } | null = null;
let ultimaPintada = -Infinity;
let paso = 0;

/** Enciende o apaga los sonidos. El audio arranca con el primer toque (iOS). */
export function activarSonido(encender: boolean): void {
  activo = encender;
  if (!encender) {
    audio?.contexto.suspend().catch(() => undefined);
    return;
  }
  despertar();
  if (escuchando) return;
  escuchando = true;
  // Se quedan puestos: iOS vuelve a detener el audio cuando la app pasa a segundo plano.
  for (const tipo of ['pointerup', 'touchend', 'keydown']) {
    window.addEventListener(tipo, despertar, { capture: true, passive: true });
  }
}

function despertar(): void {
  if (!activo || audio?.contexto.state === 'running') return;
  // Sin un toque valido, el navegador no deja empezar.
  // Los navegadores viejos no informan si lo hubo: ahi se intenta.
  if (!audio && navigator.userActivation?.isActive === false) return;
  try {
    if (!audio) {
      const contexto = new AudioContext();
      const salida = contexto.createGain();
      salida.gain.value = VOLUMEN;
      salida.connect(contexto.destination);
      audio = { contexto, salida };
    }
    audio.contexto.resume().catch(() => undefined);
  } catch {
    // Sin audio se juega igual.
  }
}

function tocarNota(frecuencia: number, demora: number, duracion: number, volumen: number): void {
  // En pausa las notas se acumularian y sonarian todas juntas al volver.
  if (!activo || audio?.contexto.state !== 'running') return;
  const { contexto, salida } = audio;
  const inicio = contexto.currentTime + demora;
  const oscilador = contexto.createOscillator();
  const envolvente = contexto.createGain();
  oscilador.type = 'sine';
  oscilador.frequency.value = frecuencia;
  // Entrada y salida graduales: un corte seco suena como un chasquido.
  envolvente.gain.setValueAtTime(0, inicio);
  envolvente.gain.linearRampToValueAtTime(volumen, inicio + 0.012);
  envolvente.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);
  oscilador.connect(envolvente).connect(salida);
  oscilador.start(inicio);
  oscilador.stop(inicio + duracion);
}

/** Muy corto y suave: puede llamarse muchas veces por segundo durante un trazo. */
export function sonarPintada(): void {
  const ahora = audio?.contexto.currentTime ?? 0;
  if (ahora - ultimaPintada < PAUSA_PINTADA_S) return;
  ultimaPintada = ahora;
  tocarNota(ESCALA[paso++ % ESCALA.length]!, 0, 0.12, 0.12);
}

export function sonarNumeroCompleto(): void {
  [523.25, 659.25, 783.99].forEach((nota, i) => tocarNota(nota, i * 0.09, 0.35, 0.2));
}

export function sonarCelebracion(): void {
  [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((nota, i) =>
    tocarNota(nota, i * 0.14, 0.5, 0.2),
  );
  [523.25, 659.25, 783.99, 1046.5].forEach((nota) => tocarNota(nota, 0.9, 1.2, 0.12));
}
