import { esperarEscrituras, hayAlmacenamiento } from './datos/base';

/** Registra el service worker y pide almacenamiento persistente. */
export function registrarPwa(): void {
  // Sin esto, iOS puede borrar el progreso. Si lo niega, queda el respaldo.
  void navigator.storage?.persist?.().catch(() => {});

  // En desarrollo no existe sw.js.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const registrar = () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch((error: unknown) => console.warn('La app no quedo disponible sin conexion', error));
  };
  // La precarga no debe competir con la primera apertura.
  if (document.readyState === 'complete') registrar();
  else addEventListener('load', registrar, { once: true });
}

async function actualizar(): Promise<void> {
  const registro = await navigator.serviceWorker.getRegistration();
  const nueva = registro?.waiting;
  if (!nueva) {
    // Instalada, la app puede pasar dias sin recargarse: se busca ahora y se aplica la proxima vez.
    await registro?.update();
    return;
  }
  await esperarEscrituras();
  // Recargar borraria el progreso que solo esta en memoria.
  if (!hayAlmacenamiento()) return;
  nueva.addEventListener('statechange', () => {
    if (nueva.state === 'activated') void esperarEscrituras().then(() => location.reload());
  });
  nueva.postMessage({ type: 'SKIP_WAITING' });
}

/** Aplica la version nueva si hay una esperando. Se llama solo al volver a la galeria. */
export function aplicarActualizacion(): void {
  if (!('serviceWorker' in navigator)) return;
  // Sin conexion no se puede buscar una version nueva; no es un error.
  actualizar().catch(() => {});
}

/** true si la app se abrio desde la pantalla de inicio. */
export function estaInstalada(): boolean {
  // Safari en iOS usa su propia propiedad.
  const { standalone } = navigator as Navigator & { standalone?: boolean };
  return standalone === true || matchMedia('(display-mode: standalone)').matches;
}
