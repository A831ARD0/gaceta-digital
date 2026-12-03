import { CACHE_DATOS, CACHE_PDF, CLAVE_GUARDADAS, urlPdf } from './reglas.js';

// Lado de la página de la lectura sin conexión: registra el service worker y le pide
// guardar ediciones. En desarrollo (vite dev) no hay service worker y todo esto no hace nada.

export const disponible = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof caches !== 'undefined';

export function registrar() {
  if (!import.meta.env?.PROD || !disponible()) return;
  navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Sin lectura sin conexión:', err));
  navigator.serviceWorker.startMessages?.();
}

export const pdfDe = (edicion, config) => urlPdf(edicion.pdfUrl, { apiUrl: config.apiUrl, origen: location.origin });

// ¿Está el PDF de esta edición guardado en el dispositivo?
export async function estaGuardada(edicion, config) {
  if (!disponible()) return false;
  try {
    return Boolean(await (await caches.open(CACHE_PDF)).match(pdfDe(edicion, config), { ignoreVary: true }));
  } catch {
    return false;
  }
}

export async function idsGuardados() {
  if (!disponible()) return new Set();
  try {
    const res = await (await caches.open(CACHE_DATOS)).match(CLAVE_GUARDADAS);
    return new Set((res ? await res.json() : []).map((g) => g.edicionId));
  } catch {
    return new Set();
  }
}

// Con "ahorro de datos" activado no se descarga nada sin que la persona lo pida.
export const ahorroDeDatos = () => Boolean(navigator.connection?.saveData);

// Pide al service worker guardar la edición completa (PDF, notas y juegos).
// Resuelve true si quedó guardada, false si no hay service worker o falló.
export async function guardarEdicion(edicion, config) {
  if (!disponible()) return false;
  const registro = await navigator.serviceWorker.getRegistration();
  if (!registro) return false;
  const activo = (await navigator.serviceWorker.ready).active;
  if (!activo) return false;
  return new Promise((resolver) => {
    const alRecibir = (ev) => {
      if (ev.data?.edicionId !== edicion.id) return;
      if (ev.data.tipo !== 'edicion-guardada' && ev.data.tipo !== 'edicion-no-guardada') return;
      navigator.serviceWorker.removeEventListener('message', alRecibir);
      if (ev.data.tipo === 'edicion-no-guardada') console.warn('No se guardó la edición:', ev.data.error);
      resolver(ev.data.tipo === 'edicion-guardada');
    };
    navigator.serviceWorker.addEventListener('message', alRecibir);
    activo.postMessage({ tipo: 'guardar-edicion', edicionId: edicion.id, titulo: edicion.titulo, pdfUrl: pdfDe(edicion, config) });
  });
}
