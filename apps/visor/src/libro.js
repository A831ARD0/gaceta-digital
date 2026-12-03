import { PageFlip } from 'page-flip/dist/js/page-flip.module.js';
import { abrirPdf, MAX_PX_ZOOM } from './pdf.js';
import { ordenDeCarga, textoContador, visibles } from './paginas.js';
import { crearGestos } from './gestos.js';

// Arma el libro hojeable dentro de `escenario` con las páginas del PDF.
// Estructura: escenario > marco (área del libro) > lienzo (se escala con el zoom) > libro (StPageFlip).
// StPageFlip elimina su contenedor al destruirse, por eso se crea uno nuevo cada vez.
export async function crearLibro(escenario, url, { onPagina, onZoom, paginaInicial = 0 } = {}) {
  const pdf = await abrirPdf(url);
  const marco = document.createElement('div');
  marco.className = 'marco';
  const lienzo = document.createElement('div');
  lienzo.className = 'lienzo';
  const contenedor = document.createElement('div');
  contenedor.className = 'libro';
  lienzo.append(contenedor);
  marco.append(lienzo);
  escenario.append(marco);

  const paginas = Array.from({ length: pdf.total }, (_, i) => {
    const div = document.createElement('div');
    div.className = 'pagina';
    if (i === 0 || i === pdf.total - 1) div.dataset.density = 'hard';
    const img = document.createElement('img');
    img.alt = `Página ${i + 1}`;
    img.decoding = 'async';
    img.draggable = false;
    div.append(img);
    contenedor.append(div);
    return div;
  });

  const inicio = Math.min(Math.max(0, paginaInicial | 0), pdf.total - 1);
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
    startPage: inicio,
    // Los gestos los maneja gestos.js para combinar hojear con zoom.
    useMouseEvents: false,
  });
  flip.loadFromHTML(paginas);

  const anchoPagina = () =>
    paginas.find((p) => p.offsetWidth)?.offsetWidth || contenedor.getBoundingClientRect().width || innerWidth;

  const normal = new Array(pdf.total).fill(null); // URL de la versión normal de cada página
  const mostrar = (i, src) => {
    const img = paginas[i].querySelector('img');
    if (img.src !== src) img.src = src;
    paginas[i].classList.add('lista');
  };
  const cargar = (i) =>
    pdf.renderPagina(i + 1, anchoPagina()).then((src) => {
      normal[i] = src;
      if (!paginas[i].classList.contains('nitida')) mostrar(i, src);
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

  const paginasVisibles = () =>
    visibles(paginas.map((p) => ({ clase: p.className, display: p.style.display })));

  // Con zoom, las páginas visibles se vuelven a dibujar con más resolución.
  let zoomGen = 0;
  async function nitidez({ ampliado, s }) {
    const mia = ++zoomGen;
    if (!ampliado) {
      for (const p of paginas.filter((p) => p.classList.contains('nitida'))) {
        p.classList.remove('nitida');
        const i = paginas.indexOf(p);
        if (normal[i]) mostrar(i, normal[i]);
      }
      return;
    }
    for (const i of paginasVisibles()) {
      try {
        const src = await pdf.renderPagina(i + 1, anchoPagina() * s, MAX_PX_ZOOM);
        if (mia !== zoomGen) return;
        paginas[i].classList.add('nitida');
        mostrar(i, src);
      } catch {
        /* se queda la versión normal */
      }
    }
  }

  const gestos = crearGestos({
    zona: escenario,
    marco,
    lienzo,
    flip,
    onCambio: (z) => {
      // Con zoom se pausa la carga de fondo para que la versión nítida salga primero.
      if (z.ampliado) generacion++;
      else cargarDesde(flip.getCurrentPageIndex());
      nitidez(z);
      onZoom?.(z);
    },
  });

  const estado = () => ({
    indice: flip.getCurrentPageIndex(),
    total: pdf.total,
    texto: textoContador(flip.getCurrentPageIndex(), pdf.total, flip.getOrientation()),
  });

  flip.on('flip', () => {
    cargarDesde(flip.getCurrentPageIndex());
    onPagina?.(estado());
  });
  flip.on('changeOrientation', () => {
    gestos.restablecer();
    onPagina?.(estado());
  });

  cargarDesde(flip.getCurrentPageIndex());
  onPagina?.(estado());

  // Al cambiar de página se sale del zoom para ver la hoja completa.
  const hojear = (accion) => {
    gestos.restablecer();
    accion();
  };

  return {
    siguiente: () => hojear(() => flip.flipNext()),
    anterior: () => hojear(() => flip.flipPrev()),
    zoom: gestos,
    estado,
    destruir: () => {
      gestos.destruir();
      flip.destroy();
      marco.remove();
    },
  };
}
