import { inicial, zoomEn, pellizco, acotar, ampliado, ESCALA_DOBLE_TOQUE } from './zoom.js';

const UMBRAL_MOVIMIENTO = 8; // px antes de considerar que el dedo arrastra
const DOBLE_TOQUE_MS = 300;
const DOBLE_TOQUE_PX = 30;
const SWIPE_MS = 250;
const SWIPE_PX = 30;

// Controla todos los gestos sobre el libro (escuchados en `zona`, toda el área del visor):
// - un dedo/mouse sin zoom: voltea la hoja (arrastre con efecto de papel o deslizamiento rápido);
// - dos dedos: zoom con pellizco; doble toque o doble clic: acercar/alejar;
// - con zoom: un dedo/mouse mueve la vista; Ctrl + rueda o pellizco del trackpad también acerca.
export function crearGestos({ zona, marco, lienzo, flip, onCambio }) {
  let estado = inicial();
  const punteros = new Map();
  let modo = null; // 'pendiente' | 'pagina' | 'paneo' | 'pellizco'
  let inicio = null;
  let inicioPellizco = null;
  let ultimoToque = null;
  let temporizador = null;
  const ac = new AbortController();
  const signal = ac.signal;

  const caja = () => marco.getBoundingClientRect();
  const dentroDelLibro = (p) => {
    const b = marco.querySelector('.stf__block')?.getBoundingClientRect();
    const r = caja();
    if (!b) return false;
    const x = p.x + r.left;
    const y = p.y + r.top;
    return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
  };
  const local = (e) => {
    const r = caja();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
  };
  // Coordenadas que espera StPageFlip: relativas a su bloque interno.
  const enLibro = (p) => {
    const b = marco.querySelector('.stf__block')?.getBoundingClientRect();
    const r = caja();
    return b ? { x: p.x + r.left - b.left, y: p.y + r.top - b.top } : p;
  };

  function aplicar(nuevo, { animar = false } = {}) {
    const r = caja();
    estado = acotar(nuevo, r.width, r.height);
    lienzo.classList.toggle('animando', animar);
    lienzo.style.transform = ampliado(estado)
      ? `translate(${estado.tx}px, ${estado.ty}px) scale(${estado.s})`
      : '';
    marco.classList.toggle('ampliado', ampliado(estado));
  }

  function asentar() {
    onCambio?.({ ...estado, ampliado: ampliado(estado) });
  }

  function alternarEn(p) {
    if (ampliado(estado)) aplicar(inicial(), { animar: true });
    else aplicar(zoomEn(estado, ESCALA_DOBLE_TOQUE, p.x, p.y), { animar: true });
    asentar();
  }

  function terminarArrastrePagina(p) {
    const dx = p.x - inicio.x;
    const dy = Math.abs(p.y - inicio.y);
    const rapido = p.t - inicio.t < SWIPE_MS;
    if (rapido && Math.abs(dx) > SWIPE_PX && dy < SWIPE_PX * 2) {
      const bloque = marco.querySelector('.stf__block')?.getBoundingClientRect();
      const esquina = bloque && enLibro(inicio).y < bloque.height / 2 ? 'top' : 'bottom';
      if (dx < 0) flip.flipNext(esquina);
      else flip.flipPrev(esquina);
      flip.userStop(enLibro(p), true);
    } else {
      flip.userStop(enLibro(p), false);
    }
  }

  function iniciarPellizco() {
    const [a, b] = [...punteros.values()];
    if (modo === 'pagina') flip.userStop(enLibro(a), false);
    modo = 'pellizco';
    inicioPellizco = {
      ...estado,
      distancia: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mx: (a.x + b.x) / 2,
      my: (a.y + b.y) / 2,
    };
  }

  const on = (tipo, fn, opciones = {}) => zona.addEventListener(tipo, fn, { ...opciones, signal });

  on('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      zona.setPointerCapture(e.pointerId);
    } catch {
      /* puntero ya liberado: se sigue sin captura */
    }
    const p = local(e);
    punteros.set(e.pointerId, p);
    if (punteros.size === 2) return iniciarPellizco();
    if (punteros.size > 2) return;
    inicio = { ...p, tx: estado.tx, ty: estado.ty };
    modo = ampliado(estado) ? 'paneo' : 'pendiente';
  });

  on('pointermove', (e) => {
    const p = local(e);
    if (!punteros.has(e.pointerId)) {
      // Mouse sin presionar: StPageFlip dobla la esquina como pista.
      if (e.pointerType === 'mouse' && !ampliado(estado) && dentroDelLibro(p)) flip.userMove(enLibro(p), false);
      return;
    }
    punteros.set(e.pointerId, p);

    if (modo === 'pellizco' && punteros.size >= 2) {
      const [a, b] = [...punteros.values()];
      aplicar(pellizco(inicioPellizco, Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2));
      return;
    }
    const movido = Math.hypot(p.x - inicio.x, p.y - inicio.y) > UMBRAL_MOVIMIENTO;
    if (modo === 'paneo') {
      if (movido) inicio.movido = true;
      aplicar({ s: estado.s, tx: inicio.tx + p.x - inicio.x, ty: inicio.ty + p.y - inicio.y });
    } else if (modo === 'pendiente' && movido && dentroDelLibro(inicio)) {
      modo = 'pagina';
      flip.startUserTouch(enLibro(inicio));
      flip.userMove(enLibro(p), true);
    } else if (modo === 'pagina') {
      flip.userMove(enLibro(p), true);
    }
  });

  function soltar(e) {
    if (!punteros.has(e.pointerId)) return;
    const p = local(e);
    punteros.delete(e.pointerId);

    if (modo === 'pellizco') {
      if (punteros.size === 1) {
        // Queda un dedo: sigue moviendo la vista desde ahí.
        const [resto] = [...punteros.values()];
        inicio = { ...resto, tx: estado.tx, ty: estado.ty, movido: true };
        modo = ampliado(estado) ? 'paneo' : null;
      } else if (punteros.size === 0) {
        modo = null;
        if (!ampliado(estado)) aplicar(inicial(), { animar: true });
        asentar();
      }
      return;
    }
    if (punteros.size > 0) return;

    if (modo === 'pagina') terminarArrastrePagina(p);
    else if ((modo === 'pendiente' && dentroDelLibro(p)) || (modo === 'paneo' && !inicio.movido)) {
      // Toque: dos seguidos alternan el zoom.
      if (ultimoToque && p.t - ultimoToque.t < DOBLE_TOQUE_MS &&
          Math.hypot(p.x - ultimoToque.x, p.y - ultimoToque.y) < DOBLE_TOQUE_PX) {
        ultimoToque = null;
        alternarEn(p);
      } else {
        ultimoToque = p;
      }
    } else if (modo === 'paneo') {
      asentar();
    }
    modo = null;
  }
  on('pointerup', soltar);
  on('pointercancel', soltar);

  on(
    'wheel',
    (e) => {
      const p = local(e);
      if (e.ctrlKey) {
        e.preventDefault();
        aplicar(zoomEn(estado, estado.s * Math.exp(-e.deltaY * 0.01), p.x, p.y));
        clearTimeout(temporizador);
        temporizador = setTimeout(asentar, 200);
      } else if (ampliado(estado)) {
        e.preventDefault();
        aplicar({ s: estado.s, tx: estado.tx - e.deltaX, ty: estado.ty - e.deltaY });
      }
    },
    { passive: false },
  );

  // Safari en iOS: evita que el navegador amplíe toda la página en lugar del libro.
  for (const tipo of ['gesturestart', 'gesturechange']) {
    on(tipo, (e) => e.preventDefault());
  }

  const centro = () => {
    const r = caja();
    return { x: r.width / 2, y: r.height / 2 };
  };

  return {
    get estado() {
      return { ...estado, ampliado: ampliado(estado) };
    },
    alternar() {
      alternarEn(centro());
    },
    acercar(factor = 1.5) {
      const c = centro();
      aplicar(zoomEn(estado, estado.s * factor, c.x, c.y), { animar: true });
      asentar();
    },
    restablecer() {
      if (!ampliado(estado)) return;
      aplicar(inicial(), { animar: true });
      asentar();
    },
    destruir() {
      ac.abort();
      clearTimeout(temporizador);
    },
  };
}
