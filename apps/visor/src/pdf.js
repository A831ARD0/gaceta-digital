import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { escalaRender } from './paginas.js';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function abrirPdf(url) {
  const doc = await getDocument({ url }).promise;
  const primera = await doc.getPage(1);
  const { width, height } = primera.getViewport({ scale: 1 });
  const cache = new Map();

  async function renderPagina(n, anchoPantalla) {
    if (cache.has(n)) return cache.get(n);
    const tarea = (async () => {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: escalaRender(base.width, anchoPantalla, devicePixelRatio) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88));
      page.cleanup();
      return URL.createObjectURL(blob);
    })();
    cache.set(n, tarea);
    return tarea;
  }

  return { total: doc.numPages, ancho: width, alto: height, renderPagina };
}
