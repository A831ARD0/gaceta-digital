import { PageFlip } from 'page-flip/dist/js/page-flip.module.js';
import { abrirPdf } from './pdf.js';
import { ordenDeCarga, textoContador } from './paginas.js';

// Arma el libro hojeable dentro de `escenario` con las páginas del PDF.
// StPageFlip elimina su contenedor al destruirse, por eso se crea uno nuevo cada vez.
export async function crearLibro(escenario, url, { onPagina } = {}) {
  const pdf = await abrirPdf(url);
  const contenedor = document.createElement('div');
  contenedor.className = 'libro';
  escenario.append(contenedor);

  const paginas = Array.from({ length: pdf.total }, (_, i) => {
    const div = document.createElement('div');
    div.className = 'pagina';
    if (i === 0 || i === pdf.total - 1) div.dataset.density = 'hard';
    const img = document.createElement('img');
    img.alt = `Página ${i + 1}`;
    img.decoding = 'async';
    div.append(img);
    contenedor.append(div);
    return div;
  });

  const anchoBase = 550;
  const flip = new PageFlip(contenedor, {
    width: anchoBase,
    height: Math.round((anchoBase * pdf.alto) / pdf.ancho),
    size: 'stretch',
    minWidth: 200,
    maxWidth: 1000,
    minHeight: 260,
    maxHeight: 1400,
    showCover: true,
    usePortrait: true,
    mobileScrollSupport: false,
    maxShadowOpacity: 0.4,
  });
  flip.loadFromHTML(paginas);

  const anchoPantalla = () => contenedor.getBoundingClientRect().width || innerWidth;
  const cargar = (i) =>
    pdf.renderPagina(i + 1, anchoPantalla()).then((src) => {
      const img = paginas[i].querySelector('img');
      if (img.src !== src) img.src = src;
      paginas[i].classList.add('lista');
    });

  // Carga progresiva: primero alrededor de la página visible, luego el resto.
  let generacion = 0;
  async function cargarDesde(indice) {
    const mia = ++generacion;
    for (const i of ordenDeCarga(indice, pdf.total)) {
      if (mia !== generacion) return;
      await cargar(i).catch(() => paginas[i].classList.add('error'));
    }
  }

  const estado = () => ({
    indice: flip.getCurrentPageIndex(),
    total: pdf.total,
    texto: textoContador(flip.getCurrentPageIndex(), pdf.total, flip.getOrientation()),
  });

  flip.on('flip', () => {
    cargarDesde(flip.getCurrentPageIndex());
    onPagina?.(estado());
  });
  flip.on('changeOrientation', () => onPagina?.(estado()));

  cargarDesde(0);
  onPagina?.(estado());

  return {
    siguiente: () => flip.flipNext(),
    anterior: () => flip.flipPrev(),
    estado,
    destruir: () => flip.destroy(),
  };
}
