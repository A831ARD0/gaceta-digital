import { h } from '../dom.js';
import { contrasenaAleatoria } from '../formato.js';
import { campo } from './ediciones.js';

const fechaHora = (iso) =>
  iso ? new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;

const QUE_HACE = {
  admin: 'todo, incluidas las cuentas y el directorio de personas',
  editor: 'ediciones, notas, juegos y métricas',
  moderador: 'solo comentarios',
};

// Cuentas del panel: quién entra y qué puede hacer.
export function montar(raiz, { api, avisar, sesion, salir }) {
  let vivo = true;
  let roles = [];
  const yo = sesion.cuenta;
  const lista = h('ul', { class: 'items' });
  const entregada = h('div', { role: 'status' });

  // Muestra una contraseña recién creada para compartirla; no se vuelve a ver.
  function mostrarContrasena(nombre, contrasena) {
    entregada.replaceChildren(
      h('div', { class: 'tarjeta entregada' },
        h('p', {}, `Contraseña de ${nombre}. Compártela por un medio seguro; no se volverá a mostrar y podrá cambiarla en "Mi cuenta".`),
        h('code', {}, contrasena),
        h('div', { class: 'acciones' },
          h('button', {
            type: 'button',
            class: 'boton secundario chico',
            onclick: async () => {
              await navigator.clipboard?.writeText(contrasena).catch(() => {});
              avisar('Contraseña copiada');
            },
          }, 'Copiar'),
          h('button', { type: 'button', class: 'boton secundario chico', onclick: () => entregada.replaceChildren() }, 'Listo'),
        ),
      ),
    );
    entregada.querySelector('code').scrollIntoView?.({ block: 'center' });
  }

  async function cambiar(boton, u, cambios, exito) {
    boton.disabled = true;
    try {
      await api.cambiarUsuario(u.id, cambios);
      avisar(exito);
      // Quien se quita a sí mismo la administración pierde esta sección.
      if (u.id === yo?.id) return salirOVolver();
      await cargar();
      return true;
    } catch (err) {
      avisar(err.message, 'mal');
      await cargar();
      return false;
    } finally {
      boton.disabled = false;
    }
  }
  async function salirOVolver() {
    try {
      await api.yo();
      location.hash = '#/';
    } catch {
      /* la sesión ya no vale: el panel vuelve a la entrada */
    }
  }

  function fila(u) {
    const soyYo = u.id === yo?.id;
    const rol = h('select', {
      'aria-label': `Rol de ${u.nombre}`,
      onchange: (ev) => {
        const nuevo = ev.currentTarget.value;
        if (soyYo && nuevo !== 'admin' && !window.confirm('Dejarás de tener acceso a esta sección. ¿Continuar?')) {
          ev.currentTarget.value = u.rol;
          return;
        }
        cambiar(ev.currentTarget, u, { rol: nuevo }, `${u.nombre} ahora tiene el rol de ${roles.find((r) => r.id === nuevo)?.nombre ?? nuevo}`);
      },
    }, roles.map((r) => h('option', { value: r.id, selected: r.id === u.rol }, r.nombre)));
    const acceso = fechaHora(u.ultimoAcceso);
    return h('li', { class: `item${u.activo ? '' : ' inactiva'}` },
      h('div', {},
        h('strong', {}, u.nombre, soyYo ? ' (tú)' : ''),
        h('span', { class: 'tenue' }, [u.usuario, u.activo ? '' : ' · Desactivada', ` · ${acceso ? `Último acceso: ${acceso}` : 'Nunca ha entrado'}`]),
      ),
      h('div', { class: 'acciones' },
        rol,
        // La propia contraseña se cambia en "Mi cuenta"; desactivarse a uno mismo no se ofrece.
        soyYo ? null : h('button', {
          type: 'button',
          class: 'boton secundario chico',
          onclick: async (ev) => {
            if (!window.confirm(`Se creará una contraseña nueva para ${u.nombre} y se cerrarán sus sesiones abiertas. ¿Continuar?`)) return;
            const contrasena = contrasenaAleatoria();
            if (await cambiar(ev.currentTarget, u, { contrasena }, 'Contraseña restablecida')) mostrarContrasena(u.nombre, contrasena);
          },
        }, 'Nueva contraseña'),
        soyYo ? null : h('button', {
          type: 'button',
          class: `boton chico ${u.activo ? 'peligro' : 'secundario'}`,
          onclick: (ev) => {
            if (u.activo && !window.confirm(`${u.nombre} ya no podrá entrar al panel. ¿Desactivar?`)) return;
            cambiar(ev.currentTarget, u, { activo: !u.activo }, u.activo ? 'Cuenta desactivada' : 'Cuenta activada');
          },
        }, u.activo ? 'Desactivar' : 'Activar'),
      ),
    );
  }

  // ---- Alta ----
  const queHace = h('small', { class: 'tenue' });
  const rolNuevo = h('select', { name: 'rol', required: true, onchange: () => (queHace.textContent = `Puede: ${QUE_HACE[rolNuevo.value] ?? ''}`) });
  const contrasena = h('input', { name: 'contrasena', required: true, minlength: 10, maxlength: 200, autocomplete: 'off', spellcheck: false });
  const form = h('form', {
    class: 'formulario',
    onsubmit: async (ev) => {
      ev.preventDefault();
      const boton = form.querySelector('[type=submit]');
      const datos = Object.fromEntries(new FormData(form));
      boton.disabled = true;
      try {
        const creada = await api.crearUsuario(datos);
        if (yo?.maestra && creada.rol === 'admin') {
          // La clave del servidor deja de servir en cuanto hay administración.
          salir();
          return avisar(`Cuenta creada. Ahora entra con el usuario "${creada.usuario}" y su contraseña.`);
        }
        avisar('Cuenta creada');
        mostrarContrasena(creada.nombre, datos.contrasena);
        form.reset();
        // Tras limpiar, el rol vuelve al más acotado de los comunes, nunca a Administración.
        rolNuevo.value = 'editor';
        contrasena.value = contrasenaAleatoria();
        await cargar();
      } catch (err) {
        avisar(err.message, 'mal');
      } finally {
        boton.disabled = false;
      }
    },
  },
    h('div', { class: 'fila' },
      campo('Nombre', h('input', { name: 'nombre', required: true, maxlength: 120, autocomplete: 'off' })),
      campo('Usuario', h('input', { name: 'usuario', required: true, minlength: 3, maxlength: 60, pattern: '[A-Za-z0-9._@\\-]+', autocapitalize: 'none', spellcheck: false, autocomplete: 'off' }), 'Sin acentos ni espacios. Ej. ana.lopez'),
    ),
    h('div', { class: 'fila' },
      h('div', { class: 'campo' }, h('label', { for: 'rol-nuevo' }, 'Rol'), Object.assign(rolNuevo, { id: 'rol-nuevo' }), queHace),
      campo('Contraseña inicial', contrasena, 'Mínimo 10 caracteres. Se propone una al azar.'),
    ),
    h('div', { class: 'acciones' }, h('button', { type: 'submit', class: 'boton' }, 'Crear cuenta')),
  );
  contrasena.value = contrasenaAleatoria();

  raiz.append(
    h('div', { class: 'encabezado' }, h('h1', { tabindex: -1 }, 'Usuarios')),
    yo?.maestra
      ? h('p', { class: 'tarjeta aviso-maestra' },
          'Entraste con la clave del servidor. Crea tu cuenta con el rol de Administración: al crearla, la clave deja de servir para entrar y esta sesión se cierra.')
      : h('p', { class: 'tenue' }, 'Cada persona entra con su usuario. Su rol decide qué secciones ve.'),
    entregada,
    h('section', { class: 'seccion' }, h('h2', {}, 'Agregar cuenta'), form),
    h('section', { class: 'seccion' }, h('h2', {}, 'Cuentas'), lista),
  );

  async function cargar() {
    try {
      const r = await api.usuarios();
      if (!vivo) return;
      roles = r.roles;
      const elegido = rolNuevo.value;
      rolNuevo.replaceChildren(
        ...roles.map((x) => h('option', { value: x.id, selected: x.id === (elegido || (yo?.maestra ? 'admin' : 'editor')) }, x.nombre)),
      );
      queHace.textContent = `Puede: ${QUE_HACE[rolNuevo.value] ?? ''}`;
      lista.replaceChildren(...(r.data.length ? r.data.map(fila) : [h('li', { class: 'tenue' }, 'Todavía no hay cuentas.')]));
    } catch (err) {
      if (vivo) lista.replaceChildren(h('li', { class: 'error' }, err.message));
    }
  }

  cargar();
  return () => (vivo = false);
}
