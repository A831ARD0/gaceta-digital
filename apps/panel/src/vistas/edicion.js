import { h, plural } from '../dom.js';
import { leerFormulario, palabrasDeTexto, textoDeParrafos } from '../formato.js';
import { campo } from './ediciones.js';

const MAX_OPCIONES = 5;

export function montar(raiz, ctx, { id }) {
  const { api, avisar, ir, config } = ctx;
  let vivo = true;
  let enfocar = null; // botón que recupera el foco tras recargar (al mover una nota)

  // Ejecuta una acción con el botón desactivado y avisa el resultado.
  async function accion(boton, fn, exito) {
    if (boton) boton.disabled = true;
    try {
      await fn();
      if (exito) avisar(exito);
      await cargar();
    } catch (err) {
      avisar(err.message, 'mal');
    } finally {
      if (boton) boton.disabled = false;
    }
  }
  const confirmar = (texto) => window.confirm(texto);

  async function cargar() {
    let ed;
    try {
      ed = await api.edicion(id);
    } catch (err) {
      if (vivo) raiz.replaceChildren(h('p', { class: 'error' }, err.status === 404 ? 'Esta edición ya no existe.' : err.message), volver());
      return;
    }
    if (!vivo) return;
    const y = raiz.closest('.vista')?.scrollTop ?? 0;
    raiz.replaceChildren(encabezado(ed), datos(ed), pdf(ed), notas(ed), trivia(ed), sopa(ed));
    if (raiz.closest('.vista')) raiz.closest('.vista').scrollTop = y;
    if (enfocar) {
      const [clave, otra] = enfocar;
      enfocar = null;
      const b = raiz.querySelector(`[data-foco="${clave}"]:not(:disabled)`) ?? raiz.querySelector(`[data-foco="${otra}"]`);
      b?.focus();
    }
  }

  // Botones ↑ ↓ para cambiar el orden en que aparecen en la gaceta.
  function mover(lista, i, campo, titulo) {
    const boton = (paso, simbolo, texto) => {
      const destino = i + paso;
      const clave = `${campo}:${lista[i].id}:${paso}`;
      return h('button', {
        type: 'button',
        class: 'boton secundario chico mover',
        'data-foco': clave,
        'aria-label': `${texto}: ${titulo}`,
        title: texto,
        disabled: destino < 0 || destino >= lista.length,
        onclick: (ev) => {
          const ids = lista.map((x) => x.id);
          [ids[i], ids[destino]] = [ids[destino], ids[i]];
          enfocar = [clave, `${campo}:${lista[i].id}:${-paso}`];
          accion(ev.currentTarget, () => api.ordenar(ed().id, { [campo]: ids }));
        },
      }, simbolo);
    };
    return [boton(-1, '↑', 'Subir'), boton(1, '↓', 'Bajar')];
  }

  const volver = () => h('a', { href: '#/', class: 'volver' }, '← Ediciones');

  // URL para abrir un archivo: los PDF del panel salen de la API; los de ejemplo, del visor.
  const urlArchivo = (url) => (url.startsWith('/v1/') ? `${config.apiUrl}${url}` : config.visorUrl ? `${config.visorUrl}${url}` : url);

  function encabezado(ed) {
    const publicada = ed.estado === 'publicada';
    const botones = h('div', { class: 'acciones' });
    if (publicada) {
      botones.append(
        h('button', {
          type: 'button',
          class: 'boton secundario',
          onclick: (ev) =>
            confirmar('La edición dejará de verse en la gaceta. ¿Continuar?') &&
            accion(ev.currentTarget, () => api.cambiarEdicion(ed.id, { estado: 'borrador' }), 'La edición volvió a borrador'),
        }, 'Pasar a borrador'),
      );
      if (config.visorUrl) {
        botones.append(h('a', { class: 'boton secundario', href: `${config.visorUrl}/revista?edicion=${encodeURIComponent(ed.id)}`, target: '_blank', rel: 'noopener' }, 'Ver en la gaceta'));
      }
    } else {
      botones.append(
        h('button', {
          type: 'button',
          class: 'boton',
          disabled: !ed.pdfUrl,
          title: ed.pdfUrl ? '' : 'Sube el PDF para poder publicar',
          onclick: (ev) =>
            confirmar('La edición se verá en la gaceta para todos los lectores. ¿Publicar?') &&
            accion(ev.currentTarget, () => api.cambiarEdicion(ed.id, { estado: 'publicada' }), 'Edición publicada'),
        }, 'Publicar'),
        h('button', {
          type: 'button',
          class: 'boton peligro',
          onclick: async (ev) => {
            const boton = ev.currentTarget;
            if (!confirmar(`Se borrará "${ed.titulo}" con sus notas, juegos y PDF. No se puede deshacer. ¿Borrar?`)) return;
            boton.disabled = true;
            try {
              await api.borrarEdicion(ed.id);
              avisar('Edición borrada');
              ir('#/');
            } catch (err) {
              avisar(err.message, 'mal');
              boton.disabled = false;
            }
          },
        }, 'Borrar edición'),
      );
    }
    return h('div', {},
      volver(),
      h('div', { class: 'encabezado' },
        h('div', {},
          h('h1', { tabindex: -1 }, ed.titulo),
          h('span', { class: `estado estado-${ed.estado}` }, publicada ? 'Publicada' : 'Borrador'),
          !publicada && !ed.pdfUrl ? h('span', { class: 'tenue pendiente' }, ' Falta el PDF para publicar') : null,
        ),
        botones,
      ),
    );
  }

  function datos(ed) {
    const form = h('form', {
      class: 'formulario',
      onsubmit: (ev) => {
        ev.preventDefault();
        accion(form.querySelector('[type=submit]'), () => api.cambiarEdicion(ed.id, leerFormulario(form)), 'Datos guardados');
      },
    },
      h('div', { class: 'fila' },
        campo('Número', h('input', { type: 'number', name: 'numero', min: 1, value: ed.numero ?? '' })),
        campo('Fecha de publicación', h('input', { type: 'date', name: 'publicadaEn', required: true, value: ed.publicadaEn })),
      ),
      campo('Título', h('input', { name: 'titulo', required: true, maxlength: 120, value: ed.titulo })),
      h('div', { class: 'acciones' }, h('button', { type: 'submit', class: 'boton secundario' }, 'Guardar datos')),
    );
    return seccion('Datos de la edición', form);
  }

  function pdf(ed) {
    const archivo = h('input', { type: 'file', accept: 'application/pdf,.pdf', id: 'pdf' });
    const avance = h('progress', { max: 1, value: 0, hidden: true });
    const boton = h('button', { type: 'submit', class: 'boton secundario' }, ed.pdfUrl ? 'Reemplazar PDF' : 'Subir PDF');
    const form = h('form', {
      class: 'formulario',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const elegido = archivo.files[0];
        if (!elegido) return avisar('Elige un archivo PDF', 'mal');
        if (ed.pdfUrl && ed.estado === 'publicada' && !confirmar('Los lectores verán el PDF nuevo desde ahora. ¿Reemplazar?')) return;
        avance.hidden = false;
        await accion(boton, () => api.subirPdf(ed.id, elegido, (p) => (avance.value = p)), 'PDF guardado');
        avance.hidden = true;
      },
    },
      ed.pdfUrl
        ? h('p', {}, 'PDF actual: ', h('a', { href: urlArchivo(ed.pdfUrl), target: '_blank', rel: 'noopener' }, 'abrir'))
        : h('p', { class: 'tenue' }, 'Esta edición todavía no tiene PDF.'),
      campo('Archivo', archivo, 'Exporta la revista a PDF con las páginas en orden; las notas apuntan a esos números de página.'),
      avance,
      h('div', { class: 'acciones' }, boton),
    );
    return seccion('PDF de la revista', form);
  }

  // ---- Notas ----
  function formNota(nota, alCancelar) {
    const form = h('form', {
      class: 'formulario tarjeta',
      onsubmit: (ev) => {
        ev.preventDefault();
        const datos = leerFormulario(form);
        accion(
          form.querySelector('[type=submit]'),
          () => (nota ? api.cambiarNota(nota.id, datos) : api.crearNota(ed().id, datos)),
          nota ? 'Nota guardada' : 'Nota agregada',
        );
      },
    },
      campo('Título', h('input', { name: 'titulo', required: true, maxlength: 160, value: nota?.titulo ?? '' })),
      h('div', { class: 'fila' },
        campo('Página', h('input', { type: 'number', name: 'pagina', min: 1, value: nota?.pagina ?? '' })),
        campo('Sección', h('input', { name: 'seccion', maxlength: 60, value: nota?.seccion ?? '' })),
        campo('Región', h('input', { name: 'region', maxlength: 60, value: nota?.region ?? '' })),
      ),
      campo('Resumen', h('textarea', { name: 'resumen', rows: 2, maxlength: 400 }, nota?.resumen ?? '')),
      campo('Texto', h('textarea', { name: 'cuerpo', rows: 8 }, textoDeParrafos(nota?.cuerpo)), 'Separa los párrafos con una línea en blanco.'),
      h('div', { class: 'acciones' },
        h('button', { type: 'submit', class: 'boton' }, nota ? 'Guardar nota' : 'Agregar nota'),
        h('button', { type: 'button', class: 'boton secundario', onclick: alCancelar }, 'Cancelar'),
      ),
    );
    return form;
  }

  let edicionActual = null;
  const ed = () => edicionActual;

  function notas(e) {
    edicionActual = e;
    const lista = h('ul', { class: 'items' });
    for (const [i, n] of e.notas.entries()) {
      const item = h('li', { class: 'item' },
        h('div', {},
          h('strong', {}, n.titulo),
          h('span', { class: 'tenue' }, [n.pagina ? `pág. ${n.pagina}` : 'sin página', n.seccion ? ` · ${n.seccion}` : '', n.region ? ` · ${n.region}` : '', ` · ${plural(n.totalComentarios, 'comentario', 'comentarios')}`]),
        ),
        h('div', { class: 'acciones' },
          e.notas.length > 1 ? mover(e.notas, i, 'notas', n.titulo) : null,
          h('button', { type: 'button', class: 'boton secundario chico', onclick: () => item.replaceWith(h('li', {}, formNota(n, cargar))) }, 'Editar'),
          h('button', {
            type: 'button',
            class: 'boton peligro chico',
            onclick: (ev) =>
              confirmar(`Se borrará la nota "${n.titulo}" con sus comentarios y reacciones. ¿Borrar?`) &&
              accion(ev.currentTarget, () => api.borrarNota(n.id), 'Nota borrada'),
          }, 'Borrar'),
        ),
      );
      lista.append(item);
    }
    const agregar = h('button', {
      type: 'button',
      class: 'boton',
      onclick: () => {
        const form = formNota(null, () => form.replaceWith(agregar));
        agregar.replaceWith(form);
        form.querySelector('[name=titulo]').focus();
      },
    }, '+ Agregar nota');
    return seccion(`Notas (${e.notas.length})`, e.notas.length > 1 ? h('p', { class: 'tenue' }, 'Las notas aparecen en la gaceta en este orden.') : null, e.notas.length ? lista : h('p', { class: 'tenue' }, 'Sin notas todavía.'), agregar);
  }

  // ---- Trivia ----
  function formTrivia(t, alCancelar) {
    const grupo = `correcta-${t?.id ?? 'nueva'}`;
    const filas = Array.from({ length: MAX_OPCIONES }, (_, i) =>
      h('div', { class: 'opcion' },
        h('input', { type: 'radio', name: grupo, value: String(i), checked: (t?.correcta ?? 0) === i, 'aria-label': `Opción ${i + 1} es la correcta` }),
        h('input', { name: 'opcion', value: t?.opciones[i] ?? '', maxlength: 120, placeholder: i < 2 ? `Opción ${i + 1}` : `Opción ${i + 1} (opcional)`, 'aria-label': `Opción ${i + 1}` }),
      ),
    );
    const form = h('form', {
      class: 'formulario tarjeta',
      onsubmit: (ev) => {
        ev.preventDefault();
        // Las opciones vacías se quitan; la correcta se recalcula sobre las que quedan.
        const llenas = [];
        let correcta = -1;
        filas.forEach((fila, i) => {
          const texto = fila.querySelector('[name=opcion]').value.trim();
          if (!texto) return;
          if (fila.querySelector('[type=radio]').checked) correcta = llenas.length;
          llenas.push(texto);
        });
        if (llenas.length < 2) return avisar('Escribe al menos dos opciones', 'mal');
        if (correcta < 0) return avisar('Marca cuál opción es la correcta', 'mal');
        const datos = { pregunta: form.querySelector('[name=pregunta]').value, opciones: llenas, correcta };
        accion(
          form.querySelector('[type=submit]'),
          () => (t ? api.cambiarTrivia(t.id, datos) : api.crearTrivia(ed().id, datos)),
          t ? 'Pregunta guardada' : 'Pregunta agregada',
        );
      },
    },
      campo('Pregunta', h('input', { name: 'pregunta', required: true, maxlength: 300, value: t?.pregunta ?? '' })),
      h('fieldset', { class: 'opciones' }, h('legend', {}, 'Opciones (marca la correcta)'), filas),
      h('div', { class: 'acciones' },
        h('button', { type: 'submit', class: 'boton' }, t ? 'Guardar pregunta' : 'Agregar pregunta'),
        h('button', { type: 'button', class: 'boton secundario', onclick: alCancelar }, 'Cancelar'),
      ),
    );
    return form;
  }

  function trivia(e) {
    const lista = h('ul', { class: 'items' });
    for (const [i, t] of e.trivia.entries()) {
      const item = h('li', { class: 'item' },
        h('div', {}, h('strong', {}, t.pregunta), h('span', { class: 'tenue' }, `Correcta: ${t.opciones[t.correcta]} · ${t.opciones.length} opciones`)),
        h('div', { class: 'acciones' },
          e.trivia.length > 1 ? mover(e.trivia, i, 'trivias', t.pregunta) : null,
          h('button', { type: 'button', class: 'boton secundario chico', onclick: () => item.replaceWith(h('li', {}, formTrivia(t, cargar))) }, 'Editar'),
          h('button', {
            type: 'button',
            class: 'boton peligro chico',
            onclick: (ev) =>
              confirmar('Se borrará la pregunta y los puntos que ya ganaron con ella. ¿Borrar?') &&
              accion(ev.currentTarget, () => api.borrarTrivia(t.id), 'Pregunta borrada'),
          }, 'Borrar'),
        ),
      );
      lista.append(item);
    }
    const agregar = h('button', {
      type: 'button',
      class: 'boton',
      onclick: () => {
        const form = formTrivia(null, () => form.replaceWith(agregar));
        agregar.replaceWith(form);
        form.querySelector('[name=pregunta]').focus();
      },
    }, '+ Agregar pregunta');
    return seccion(`Trivia (${e.trivia.length})`, e.trivia.length ? lista : h('p', { class: 'tenue' }, 'Sin preguntas todavía.'), agregar);
  }

  // ---- Sopa de letras ----
  function sopa(e) {
    const form = h('form', {
      class: 'formulario',
      onsubmit: (ev) => {
        ev.preventDefault();
        const datos = {
          titulo: form.querySelector('[name=titulo]').value,
          palabras: palabrasDeTexto(form.querySelector('[name=palabras]').value),
        };
        accion(form.querySelector('[type=submit]'), () => api.guardarSopa(e.id, datos), 'Sopa de letras guardada');
      },
    },
      campo('Título', h('input', { name: 'titulo', maxlength: 80, value: e.sopa?.titulo ?? '', placeholder: 'Ej. Encuentra las palabras de esta edición' })),
      campo(
        'Palabras',
        h('textarea', { name: 'palabras', rows: 3, placeholder: 'GACETA, EQUIPO, FAMILIA' }, (e.sopa?.palabras ?? []).join(', ')),
        'De 3 a 10 palabras de 3 a 10 letras, separadas por comas. Los acentos se quitan; la Ñ se conserva.',
      ),
      h('div', { class: 'acciones' },
        h('button', { type: 'submit', class: 'boton secundario' }, 'Guardar sopa'),
        e.sopa
          ? h('button', {
              type: 'button',
              class: 'boton peligro',
              onclick: (ev) => confirmar('¿Quitar la sopa de letras de esta edición?') && accion(ev.currentTarget, () => api.borrarSopa(e.id), 'Sopa de letras quitada'),
            }, 'Quitar sopa')
          : null,
      ),
    );
    return seccion('Sopa de letras', form);
  }

  cargar();
  raiz.append(h('p', { class: 'tenue' }, 'Cargando edición…'));
  return () => (vivo = false);
}

function seccion(titulo, ...contenido) {
  return h('section', { class: 'seccion' }, h('h2', {}, titulo), ...contenido);
}
