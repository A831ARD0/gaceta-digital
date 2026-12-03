import { h, fechaLarga, plural } from '../dom.js';
import { cargando, fallo, tarjetaNota } from './comun.js';
import { idsGuardados } from '../sin-conexion/cliente.js';

export function montar(contenedor, { api, config, ediciones }) {
  document.title = `Archivo · ${config.pubName}`;
  const resultados = h('div', { class: 'resultados', 'aria-live': 'polite' });
  const listaEdiciones = h('ul', { class: 'tarjetas ediciones' },
    ediciones.map((e, i) =>
      h('li', {},
        h('a', { class: 'tarjeta edicion', href: `/revista?edicion=${encodeURIComponent(e.id)}` },
          h('span', { class: 'lomo', style: `background:${i % 2 ? 'var(--acento)' : 'var(--primario)'}`, 'aria-hidden': 'true' }),
          h('span', { class: 'edicion-texto' },
            h('strong', {}, e.titulo),
            h('span', { class: 'meta' }, [e.numero ? `Nº ${e.numero}` : null, fechaLarga(e.publicadaEn), plural(e.notas ?? 0, 'nota', 'notas')].filter(Boolean).join(' · ')),
            h('span', { class: 'guardada', dataset: { guardada: e.id }, hidden: true }, '✓ Disponible sin conexión'),
          ),
        ),
      ),
    ),
  );
  const campo = h('input', { type: 'search', id: 'buscar', placeholder: 'Ej. torneo, Región Sur, salud', autocomplete: 'off' });

  let espera = null;
  let consulta = 0;
  campo.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(buscar, 300);
  });

  async function buscar() {
    const q = campo.value.trim();
    const mia = ++consulta;
    if (q.length < 2) {
      resultados.replaceChildren();
      listaEdiciones.hidden = false;
      return;
    }
    listaEdiciones.hidden = true;
    resultados.replaceChildren(cargando('Buscando…'));
    try {
      const data = await api.buscar(q);
      if (mia !== consulta) return;
      resultados.replaceChildren(
        h('p', { class: 'pista' }, data.length ? `${plural(data.length, 'resultado', 'resultados')}` : `Sin resultados para «${q}».`),
        h('div', { class: 'tarjetas' }, data.map(tarjetaNota)),
      );
    } catch {
      if (mia === consulta) resultados.replaceChildren(fallo('No se pudo buscar. Inténtalo de nuevo.'));
    }
  }

  contenedor.append(
    h('h1', { class: 'titulo', tabindex: '-1' }, 'Archivo'),
    h('form', { class: 'buscador', role: 'search', onsubmit: (ev) => { ev.preventDefault(); clearTimeout(espera); buscar(); } },
      h('label', { for: 'buscar' }, 'Buscar en todas las ediciones'),
      campo,
    ),
    resultados,
    ediciones.length ? listaEdiciones : h('p', { class: 'estado-texto' }, 'Todavía no hay ediciones publicadas.'),
  );

  // Marca las ediciones guardadas en el dispositivo.
  idsGuardados().then((ids) => {
    for (const marca of listaEdiciones.querySelectorAll('[data-guardada]')) marca.hidden = !ids.has(marca.dataset.guardada);
  });

  return () => clearTimeout(espera);
}
