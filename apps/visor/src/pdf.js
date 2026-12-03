import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { escalaRender, cubeta } from './paginas.js';

GlobalWorkerOptions.workerSrc = workerUrl;

// Ancho máximo en píxeles: normal para hojear, mayor para leer con zoom.
export const MAX_PX_NORMAL = 2000;
export const MAX_PX_ZOOM = 3000;

export async function abrirPdf(url) {
  const doc = await getDocument({ url }).promise;
  const primera = await doc.getPage(1);
  const { width, height } = primera.getViewport({ scale: 1 });
  const cache = new Map();

  async function renderPagina(n, anchoPantalla, maxPx = MAX_PX_NORMAL) {
    const escala = escalaRender(width, anchoPantalla, devicePixelRatio, maxPx);
    const clave = `${n}@${cubeta(width * escala)}`;
    if (cache.has(clave)) return cache.get(clave);
    const tarea = (async () => {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: cubeta(width * escala) / width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88));
      canvas.width = canvas.height = 0; // libera memoria del canvas de inmediato
      page.cleanup();
      return URL.createObjectURL(blob);
    })();
    cache.set(clave, tarea);
    tarea.catch(() => cache.delete(clave));
    return tarea;
  }

  return { total: doc.numPages, ancho: width, alto: height, renderPagina };
}
