import { h, plural } from '../dom.js';
import { fechaCorta, leerFormulario } from '../formato.js';

const hoy = () => new Date().toISOString().slice(0, 10);

export function montar(raiz, ctx) {
  const { api, avisar, ir } = ctx;
  const lista = h('div', { class: 'lista' }, h('p', { class: 'tenue' }, 'Cargando ediciones…'));
  const metricas = h('p', { class: 'tenue metricas' });

  const form = h(
    'form',
    {
      class: 'tarjeta formulario',
      hidden: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        const boton = form.querySelector('[type=submit]');
        boton.disabled = true;
        try {
          const ed = await api.crearEdicion(leerFormulario(form));
          avisar('Edición creada como borrador');
          ir(`#/edicion/${encodeURIComponent(ed.id)}`);
        } catch (err) {
          avisar(err.message, 'mal');
        } finally {
          boton.disabled = false;
        }
      },
    },
    h('h2', {}, 'Nueva edición'),
    h('div', { class: 'fila' },
      campo('Número', h('input', { type: 'number', name: 'numero', min: 1 })),
      campo('Fecha de publicación', h('input', { type: 'date', name: 'publicadaEn', required: true, value: hoy() })),
    ),
    campo('Título', h('input', { name: 'titulo', required: true, maxlength: 120, placeholder: 'Ej. Edición de enero' })),
    h('div', { class: 'acciones' },
      h('button', { type: 'submit', class: 'boton' }, 'Crear borrador'),
      h('button', { type: 'button', class: 'boton secundario', onclick: () => (form.hidden = true) }, 'Cancelar'),
    ),
  );

  raiz.append(
    h('div', { class: 'encabezado' },
      h('h1', { tabindex: -1 }, 'Ediciones'),
      h('button', {
        type: 'button',
        class: 'boton',
        onclick: () => {
          form.hidden = false;
          form.querySelector('[name=titulo]').focus();
        },
      }, '+ Nueva edición'),
    ),
    metricas,
    form,
    lista,
  );

  api.ediciones().then(
    (eds) => {
      lista.replaceChildren(
        ...(eds.length
          ? eds.map((e) =>
              h('a', { class: 'tarjeta fila-edicion', href: `#/edicion/${encodeURIComponent(e.id)}` },
                h('div', {},
                  h('strong', {}, e.titulo),
                  h('span', { class: 'tenue' }, [e.numero ? `Nº ${e.numero} · ` : '', fechaCorta(e.publicadaEn), ' · ', plural(e.notas, 'nota', 'notas')]),
                ),
                h('span', { class: `estado estado-${e.estado}` }, e.estado === 'publicada' ? 'Publicada' : 'Borrador'),
              ),
            )
          : [h('p', { class: 'tenue' }, 'Todavía no hay ediciones. Crea la primera.')]),
      );
    },
    (err) => lista.replaceChildren(h('p', { class: 'error' }, err.message)),
  );

  api.metricas().then(
    (m) => (metricas.textContent = `Visitas registradas: ${m.total} (${m.identificadas} con sesión de la app)`),
    () => metricas.remove(),
  );
}

export function campo(etiqueta, control, ayuda) {
  const id = control.id || `c-${Math.random().toString(36).slice(2, 9)}`;
  control.id = id;
  return h('div', { class: 'campo' }, h('label', { for: id }, etiqueta), control, ayuda ? h('small', { class: 'tenue' }, ayuda) : null);
}
