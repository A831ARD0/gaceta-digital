import { h, plural } from '../dom.js';
import { cajaSesion, cargando, fallo } from './comun.js';

export const REACCIONES = [
  ['me-gusta', 'Me gusta'],
  ['felicidades', 'Felicidades'],
  ['me-inspira', 'Me inspira'],
];

const hora = (iso) =>
  new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function montar(contenedor, { api, config, usuario }, { id }) {
  contenedor.append(cargando('Cargando nota…'));
  let activo = true;

  api.nota(id)
    .then((nota) => {
      if (!activo) return;
      contenedor.replaceChildren(armar(nota));
      contenedor.querySelector('h1')?.focus({ preventScroll: true });
    })
    .catch((err) => {
      if (!activo) return;
      contenedor.replaceChildren(err.status === 404 ? fallo('Esta nota no existe o ya no está publicada.') : fallo());
    });

  function armar(nota) {
    document.title = `${nota.titulo} · ${config.pubName}`;
    api.evento({ tipo: 'vista', edicionId: nota.edicionId, notaId: nota.id });

    const aviso = h('div', { class: 'aviso-sesion', hidden: true });
    const botones = REACCIONES.map(([tipo, etiqueta]) =>
      h('button', { type: 'button', class: 'reaccion', dataset: { tipo }, onclick: () => reaccionar(tipo) }, etiqueta),
    );
    const pintarReacciones = (conteo, mias) => {
      for (const b of botones) {
        const { tipo } = b.dataset;
        const etiqueta = REACCIONES.find(([t]) => t === tipo)[1];
        b.textContent = `${etiqueta} · ${conteo[tipo] ?? 0}`;
        b.setAttribute('aria-pressed', String(mias.includes(tipo)));
      }
    };
    pintarReacciones(nota.reacciones ?? {}, nota.misReacciones ?? []);

    async function reaccionar(tipo) {
      if (!usuario) {
        aviso.replaceChildren(cajaSesion(config, 'Inicia sesión para reaccionar y comentar.'));
        aviso.hidden = false;
        return;
      }
      try {
        const r = await api.reaccionar(nota.id, tipo);
        pintarReacciones(r.reacciones, r.misReacciones);
      } catch (err) {
        aviso.replaceChildren(err.status === 401 ? cajaSesion(config, 'Tu sesión venció. Vuelve a entrar para reaccionar.') : fallo('No se pudo guardar tu reacción.'));
        aviso.hidden = false;
      }
    }

    const tituloComentarios = h('h2', {}, `Comentarios (${nota.totalComentarios})`);
    const zonaComentarios = h('div', { class: 'comentarios' });
    if (usuario) cargarComentarios();
    else {
      zonaComentarios.append(
        cajaSesion(
          config,
          nota.totalComentarios
            ? `Esta nota tiene ${plural(nota.totalComentarios, 'comentario', 'comentarios')}. Inicia sesión para verlos y comentar.`
            : 'Inicia sesión para comentar.',
        ),
      );
    }

    async function cargarComentarios() {
      zonaComentarios.replaceChildren(cargando('Cargando comentarios…'));
      try {
        const lista = await api.comentarios(nota.id);
        const ul = h('ul', { class: 'lista-comentarios' }, lista.map(comentario));
        zonaComentarios.replaceChildren(ul, formulario(ul));
      } catch (err) {
        zonaComentarios.replaceChildren(
          err.status === 401
            ? cajaSesion(config, 'Tu sesión venció. Vuelve a entrar para ver los comentarios.')
            : fallo(navigator.onLine ? undefined : 'Los comentarios necesitan conexión. La nota sí se puede leer.'),
        );
      }
    }

    function comentario(c) {
      const mio = c.autor === usuario?.id;
      const pie = h('div', { class: 'pie-comentario' });
      if (c.estado === 'pendiente') {
        pie.append(h('span', { class: 'en-revision' }, 'En revisión · solo tú lo ves'));
      } else if (!mio) {
        const boton = h('button', {
          type: 'button',
          class: 'reportar',
          onclick: async () => {
            if (!window.confirm('¿Reportar este comentario para que el equipo editorial lo revise?')) return;
            boton.disabled = true;
            try {
              await api.reportar(c.id);
              pie.replaceChildren(h('span', { class: 'pista' }, 'Gracias, lo revisaremos.'));
            } catch (err) {
              boton.disabled = false;
              pie.append(h('span', { class: 'pista' }, err.status === 401 ? ' Tu sesión venció.' : ' No se pudo reportar.'));
            }
          },
        }, 'Reportar');
        pie.append(boton);
      }
      return h('li', { class: `tarjeta comentario${c.estado === 'pendiente' ? ' pendiente' : ''}` },
        h('div', { class: 'autor' }, mio ? 'Tú' : (c.autorNombre ?? c.autor), h('time', { datetime: c.fecha }, c.fecha ? hora(c.fecha) : '')),
        h('p', {}, c.texto),
        pie,
      );
    }

    function formulario(ul) {
      const campo = h('textarea', { id: 'nuevo-comentario', rows: 2, maxlength: 500, required: true, placeholder: 'Felicita o comenta…' });
      const estado = h('p', { class: 'pista', role: 'status' }, `Comentas como ${usuario.nombre ?? usuario.id}.`);
      const enviar = h('button', { type: 'submit', class: 'boton primario' }, 'Enviar');
      return h('form', {
        class: 'form-comentario',
        onsubmit: async (ev) => {
          ev.preventDefault();
          const texto = campo.value.trim();
          if (!texto) return;
          enviar.disabled = true;
          try {
            const nuevo = await api.comentar(nota.id, texto);
            ul.append(comentario(nuevo));
            campo.value = '';
            if (nuevo.estado === 'pendiente') {
              estado.textContent = 'Recibimos tu comentario. Se publicará cuando el equipo editorial lo revise.';
            } else {
              nota.totalComentarios++;
              tituloComentarios.textContent = `Comentarios (${nota.totalComentarios})`;
              estado.textContent = 'Comentario publicado.';
            }
          } catch (err) {
            estado.textContent = err.status === 401 ? 'Tu sesión venció; vuelve a entrar para comentar.' : (err.message || 'No se pudo publicar.');
          } finally {
            enviar.disabled = false;
          }
        },
      },
        h('label', { for: 'nuevo-comentario', class: 'sr' }, 'Escribe un comentario'),
        campo,
        enviar,
        estado,
      );
    }

    const enRevista = `/revista?edicion=${encodeURIComponent(nota.edicionId)}${nota.pagina ? `&pagina=${nota.pagina}` : ''}`;
    return h('article', { class: 'nota' },
      h('a', { class: 'volver', href: '/' }, '‹ Volver'),
      h('span', { class: 'chip' }, [nota.seccion, nota.region].filter(Boolean).join(' · ')),
      h('h1', { tabindex: '-1' }, nota.titulo),
      (nota.cuerpo ?? []).map((p) => h('p', { class: 'parrafo' }, p)),
      h('a', { class: 'boton tenue-claro', href: enRevista }, nota.pagina ? `Ver en la revista · página ${nota.pagina}` : 'Ver en la revista'),
      h('section', { class: 'bloque', 'aria-label': 'Reacciones' },
        h('h2', {}, '¿Qué te pareció?'),
        h('div', { class: 'reacciones' }, botones),
        aviso,
      ),
      h('section', { class: 'bloque' }, tituloComentarios, zonaComentarios),
    );
  }

  return () => {
    activo = false;
  };
}
