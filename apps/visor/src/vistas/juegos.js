import { h } from '../dom.js';
import { generarSopa, palabraEntre, celdasEntre } from '../sopa.js';
import { cargando, fallo, cajaSesion } from './comun.js';

const leer = (clave, def) => {
  try {
    return JSON.parse(localStorage.getItem(clave)) ?? def;
  } catch {
    return def;
  }
};
const guardar = (clave, valor) => {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* almacenamiento lleno o bloqueado: el juego sigue sin guardar avance */
  }
};

export function montar(contenedor, { api, config, ediciones, usuario }) {
  document.title = `Juegos · ${config.pubName}`;
  const edicion = ediciones[0];
  contenedor.append(h('h1', { class: 'titulo', tabindex: '-1' }, 'Juegos'));
  if (!edicion) {
    contenedor.append(h('p', { class: 'estado-texto' }, 'Todavía no hay ediciones publicadas.'));
    return;
  }
  const zona = h('div', { class: 'juegos' }, cargando('Cargando juegos…'));
  const ranking = h('section', { class: 'tarjeta ranking', 'aria-labelledby': 'titulo-ranking' });
  contenedor.append(zona, ranking);

  api.juegos(edicion.id)
    .then(({ trivia, sopa }) => {
      const piezas = [...trivia.map((t) => pregunta(t)), sopa ? sopaDeLetras(sopa) : null].filter(Boolean);
      zona.replaceChildren(...(piezas.length ? piezas : [h('p', { class: 'estado-texto' }, 'Esta edición no tiene juegos.')]));
    })
    .catch(() => zona.replaceChildren(fallo()));
  pintarRanking();

  async function pintarRanking() {
    try {
      const data = await api.ranking();
      const max = Math.max(1, ...data.map((r) => r.puntos));
      ranking.replaceChildren(
        h('h2', { id: 'titulo-ranking' }, 'Ranking por región'),
        data.length
          ? h('ol', { class: 'barras' }, data.map((r) =>
              h('li', {},
                h('div', { class: 'fila' }, h('span', {}, r.region), h('strong', {}, `${r.puntos.toLocaleString('es-MX')} pts`)),
                h('div', { class: 'barra-fondo', 'aria-hidden': 'true' }, h('div', { class: 'barra-valor', style: `width:${Math.round((r.puntos / max) * 100)}%` })),
              )))
          : h('p', { class: 'pista' }, 'Aún no hay puntos. Responde la trivia con sesión para sumar a tu región.'),
      );
    } catch {
      ranking.replaceChildren(h('h2', { id: 'titulo-ranking' }, 'Ranking por región'), fallo());
    }
  }

  function pregunta(t) {
    const clave = `gaceta:trivia:${t.id}:${usuario?.id ?? "anonimo"}`;
    const resultado = h('p', { class: 'resultado', role: 'status' });
    const extra = h('div');
    const opciones = t.opciones.map((texto, i) =>
      h('button', { type: 'button', class: 'opcion', onclick: () => responder(i) }, texto),
    );
    const marcar = ({ correcta, respuesta, elegida }) => {
      opciones.forEach((b, i) => {
        b.disabled = true;
        if (i === respuesta) b.classList.add('correcta');
        else if (i === elegida) b.classList.add('incorrecta');
      });
      resultado.className = `resultado ${correcta ? 'bien' : 'mal'}`;
    };

    async function responder(elegida) {
      opciones.forEach((b) => (b.disabled = true));
      try {
        const r = await api.responder(t.id, elegida);
        marcar({ ...r, elegida });
        guardar(clave, { correcta: r.correcta, respuesta: r.respuesta, elegida });
        if (!r.correcta) resultado.textContent = `Casi. La respuesta es «${t.opciones[r.respuesta]}».`;
        else if (r.puntos) resultado.textContent = `¡Correcto! Sumaste ${r.puntos} puntos para tu región.`;
        else if (r.yaRespondida) resultado.textContent = '¡Correcto! Ya habías respondido esta pregunta.';
        else if (!r.identificado) {
          resultado.textContent = '¡Correcto!';
          extra.replaceChildren(cajaSesion(config, 'Inicia sesión para sumar puntos a tu región.'));
        } else resultado.textContent = '¡Correcto!';
        if (r.puntos) pintarRanking();
      } catch {
        opciones.forEach((b) => (b.disabled = false));
        resultado.textContent = 'No se pudo enviar tu respuesta. Inténtalo de nuevo.';
      }
    }

    const previa = leer(clave, null);
    if (previa) {
      marcar(previa);
      resultado.textContent = previa.correcta ? '¡Correcto! Ya respondiste esta pregunta.' : `Ya respondiste. La respuesta es «${t.opciones[previa.respuesta]}».`;
    }
    return h('section', { class: 'tarjeta juego' },
      h('span', { class: 'chip' }, 'Trivia'),
      h('h2', {}, t.pregunta),
      h('div', { class: 'opciones' }, opciones),
      resultado,
      extra,
    );
  }

  function sopaDeLetras(datos) {
    const sopa = generarSopa(datos.palabras, { semilla: datos.id });
    const clave = `gaceta:sopa:${datos.id}`;
    const encontradas = new Set(leer(clave, []).filter((p) => sopa.palabras.includes(p)));
    let inicio = null;
    const estado = h('p', { class: 'pista', role: 'status' }, 'Toca la primera y la última letra de cada palabra.');
    const lista = h('ul', { class: 'palabras' });
    const celdas = sopa.celdas.map((fila, f) =>
      fila.map((letra, c) =>
        h('button', {
          type: 'button',
          class: 'celda',
          role: 'gridcell',
          'aria-label': `${letra}, fila ${f + 1}, columna ${c + 1}`,
          onclick: () => tocar([f, c]),
        }, letra),
      ),
    );
    const celda = ([f, c]) => celdas[f][c];

    const pintar = () => {
      for (const b of celdas.flat()) b.classList.remove('hallada');
      for (const u of sopa.ubicaciones) {
        if (encontradas.has(u.palabra)) for (const p of celdasEntre(u.inicio, u.fin)) celda(p).classList.add('hallada');
      }
      lista.replaceChildren(...sopa.palabras.map((p) => h('li', { class: encontradas.has(p) ? 'hallada' : '' }, p)));
      if (encontradas.size === sopa.palabras.length) estado.textContent = '¡Encontraste todas las palabras!';
    };

    function tocar(pos) {
      if (!inicio) {
        inicio = pos;
        celda(pos).classList.add('elegida');
        estado.textContent = `Elegiste la ${celda(pos).textContent}. Ahora toca la última letra.`;
        return;
      }
      celda(inicio).classList.remove('elegida');
      const palabra = palabraEntre(sopa, inicio, pos);
      inicio = null;
      if (palabra && !encontradas.has(palabra)) {
        encontradas.add(palabra);
        guardar(clave, [...encontradas]);
        estado.textContent = `¡Encontraste ${palabra}! Llevas ${encontradas.size} de ${sopa.palabras.length}.`;
        pintar();
      } else {
        estado.textContent = palabra ? `${palabra} ya estaba encontrada.` : 'No es una palabra de la lista. Intenta otra vez.';
      }
    }

    pintar();
    return h('section', { class: 'tarjeta juego' },
      h('span', { class: 'chip' }, 'Pasatiempos'),
      h('h2', {}, datos.titulo || 'Sopa de letras'),
      h('div', { class: 'sopa', role: 'grid', 'aria-label': 'Sopa de letras', style: `--tam:${sopa.tam}` },
        celdas.map((fila) => h('div', { role: 'row', class: 'sopa-fila' }, fila)),
      ),
      estado,
      lista,
    );
  }
}
