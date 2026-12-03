import { h, plural } from '../dom.js';
import { leerCsvPersonas } from '../formato.js';
import { campo } from './ediciones.js';

const MAX_PERSONAS = 20000;

// Directorio de personas: da nombre a los autores de los comentarios.
export function montar(raiz, { api, avisar }) {
  let vivo = true;
  let turno = 0;
  let leidas = null;

  const total = h('p', { class: 'tenue metricas' });
  const resultados = h('ul', { class: 'items' });
  const buscar = h('input', { type: 'search', placeholder: 'Buscar por nombre, id o región', 'aria-label': 'Buscar personas' });
  let espera;
  buscar.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(cargar, 300);
  });

  const archivo = h('input', { type: 'file', accept: '.csv,text/csv' });
  const reemplazar = h('input', { type: 'checkbox', id: 'reemplazar' });
  const resumen = h('div', { class: 'tenue', role: 'status' });
  const importar = h('button', { type: 'submit', class: 'boton', disabled: true }, 'Importar');

  archivo.addEventListener('change', async () => {
    leidas = null;
    importar.disabled = true;
    const f = archivo.files[0];
    if (!f) return resumen.replaceChildren();
    const { personas, errores } = leerCsvPersonas(await f.text());
    const avisos = errores.slice(0, 5).map((e) => h('li', {}, e));
    if (errores.length > 5) avisos.push(h('li', {}, `… y ${errores.length - 5} más`));
    if (personas.length > MAX_PERSONAS) {
      resumen.replaceChildren(h('p', { class: 'error' }, `El archivo tiene ${personas.length} personas; el máximo por importación es ${MAX_PERSONAS}.`));
      return;
    }
    resumen.replaceChildren(
      h('p', {}, personas.length ? `Listas para importar: ${plural(personas.length, 'persona', 'personas')}.` : 'No se encontró ninguna persona.'),
      personas.length
        ? h('p', {}, 'Ejemplo: ', personas.slice(0, 3).map((p) => `${p.nombre} (${p.id})`).join(', '))
        : null,
      avisos.length ? h('ul', { class: 'error' }, avisos) : null,
    );
    if (personas.length) {
      leidas = personas;
      importar.disabled = false;
    }
  });

  const form = h('form', {
    class: 'formulario',
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (!leidas) return;
      if (reemplazar.checked && !window.confirm('Se borrarán del directorio las personas que no vengan en este archivo. ¿Continuar?')) return;
      importar.disabled = true;
      try {
        const r = await api.importarPersonas(leidas, reemplazar.checked);
        avisar(`Directorio actualizado: ${plural(r.guardadas, 'persona', 'personas')}${r.borradas ? `, ${r.borradas} borradas` : ''}`);
        form.reset();
        resumen.replaceChildren();
        leidas = null;
        cargar();
      } catch (err) {
        avisar(err.message, 'mal');
        importar.disabled = false;
      }
    },
  },
    campo('Archivo CSV', archivo, 'Primera fila con los encabezados id, nombre y región (opcional). El id es el mismo que manda la app en el token.'),
    h('label', { class: 'casilla', for: 'reemplazar' }, reemplazar, ' Reemplazar el directorio completo (borra a quien no venga en el archivo)'),
    resumen,
    h('div', { class: 'acciones' }, importar),
  );

  raiz.append(
    h('div', { class: 'encabezado' }, h('h1', { tabindex: -1 }, 'Personas')),
    h('p', { class: 'tenue' }, 'El nombre del directorio aparece en los comentarios. Si alguien no está, se usa el nombre que mande la app o, al final, su id.'),
    total,
    h('section', { class: 'seccion' }, h('h2', {}, 'Importar directorio'), form),
    h('section', { class: 'seccion' }, h('h2', {}, 'Buscar'), buscar, resultados),
  );

  async function cargar() {
    const mio = ++turno;
    try {
      const r = await api.personas(buscar.value);
      if (!vivo || mio !== turno) return;
      total.textContent = `En el directorio: ${plural(r.total, 'persona', 'personas')}.`;
      resultados.replaceChildren(
        ...(r.data.length
          ? r.data.map((p) => h('li', { class: 'item' }, h('div', {}, h('strong', {}, p.nombre), h('span', { class: 'tenue' }, [p.id, p.region ? ` · ${p.region}` : '']))))
          : [h('li', { class: 'tenue' }, r.total ? 'Nadie coincide con la búsqueda.' : 'El directorio está vacío.')]),
      );
    } catch (err) {
      if (vivo && mio === turno) resultados.replaceChildren(h('li', { class: 'error' }, err.message));
    }
  }

  cargar();
  return () => {
    vivo = false;
    clearTimeout(espera);
  };
}
