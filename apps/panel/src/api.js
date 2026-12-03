export class ErrorApi extends Error {
  constructor(status, mensaje) {
    super(mensaje || `La API respondió ${status}`);
    this.status = status;
  }
}

const LLAVE = 'gaceta:panel:sesion';

// La sesión del panel vive en sessionStorage: se cierra al cerrar la pestaña.
export function createSesion(almacen = globalThis.sessionStorage) {
  const leer = () => {
    try {
      const s = JSON.parse(almacen?.getItem(LLAVE) ?? 'null');
      return s && s.expira * 1000 > Date.now() ? s : null;
    } catch {
      return null;
    }
  };
  return {
    get token() {
      return leer()?.token ?? null;
    },
    // Cuenta con su nombre, rol y permisos (ediciones, comentarios, personas, usuarios, metricas).
    get cuenta() {
      return leer()?.cuenta ?? null;
    },
    puede: (permiso) => Boolean(leer()?.cuenta?.permisos?.includes(permiso)),
    guardar: (s) => almacen?.setItem(LLAVE, JSON.stringify(s)),
    actualizarCuenta(cuenta) {
      const s = leer();
      if (s) almacen?.setItem(LLAVE, JSON.stringify({ ...s, cuenta }));
    },
    cerrar: () => almacen?.removeItem(LLAVE),
  };
}

export function createApi({ base = '', sesion, alCaducar = () => {}, fetchFn = (...a) => fetch(...a), xhr = () => new XMLHttpRequest() }) {
  const auth = () => (sesion.token ? { authorization: `Bearer ${sesion.token}` } : {});

  const revisar = (status, datos) => {
    if (status === 401 && sesion.token) {
      sesion.cerrar();
      alCaducar();
    }
    if (status < 200 || status >= 300) throw new ErrorApi(status, datos?.error);
    return datos;
  };

  async function pedir(ruta, { method = 'GET', body } = {}) {
    const res = await fetchFn(`${base}${ruta}`, {
      method,
      headers: { ...auth(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const datos = res.status === 204 ? null : await res.json().catch(() => null);
    return revisar(res.status, datos);
  }
  const r = (id) => encodeURIComponent(id);

  return {
    // Sin usuario se entra con la clave del servidor (solo mientras no haya administradores).
    async entrar(usuario, clave) {
      const s = await pedir('/v1/panel/sesion', { method: 'POST', body: { usuario: usuario || undefined, clave } });
      sesion.guardar(s);
      return s;
    },
    async yo() {
      const cuenta = await pedir('/v1/panel/yo');
      sesion.actualizarCuenta(cuenta);
      return cuenta;
    },
    async cambiarContrasena(actual, nueva) {
      const s = await pedir('/v1/panel/yo/contrasena', { method: 'PUT', body: { actual, nueva } });
      sesion.guardar(s);
      return s;
    },
    usuarios: () => pedir('/v1/panel/usuarios'),
    bitacora: ({ cuenta, tipo, antes } = {}) => {
      const q = new URLSearchParams();
      if (cuenta) q.set('cuenta', cuenta);
      if (tipo) q.set('tipo', tipo);
      if (antes) q.set('antes', String(antes));
      return pedir(`/v1/panel/bitacora${q.size ? `?${q}` : ''}`);
    },
    crearUsuario: (datos) => pedir('/v1/panel/usuarios', { method: 'POST', body: datos }),
    cambiarUsuario: (id, datos) => pedir(`/v1/panel/usuarios/${r(id)}`, { method: 'PATCH', body: datos }),
    ediciones: async () => (await pedir('/v1/panel/ediciones')).data,
    edicion: (id) => pedir(`/v1/panel/ediciones/${r(id)}`),
    crearEdicion: (datos) => pedir('/v1/panel/ediciones', { method: 'POST', body: datos }),
    cambiarEdicion: (id, datos) => pedir(`/v1/panel/ediciones/${r(id)}`, { method: 'PATCH', body: datos }),
    borrarEdicion: (id) => pedir(`/v1/panel/ediciones/${r(id)}`, { method: 'DELETE' }),
    crearNota: (edicionId, datos) => pedir(`/v1/panel/ediciones/${r(edicionId)}/notas`, { method: 'POST', body: datos }),
    cambiarNota: (id, datos) => pedir(`/v1/panel/notas/${r(id)}`, { method: 'PATCH', body: datos }),
    borrarNota: (id) => pedir(`/v1/panel/notas/${r(id)}`, { method: 'DELETE' }),
    ordenar: (edicionId, orden) => pedir(`/v1/panel/ediciones/${r(edicionId)}/orden`, { method: 'PUT', body: orden }),
    crearTrivia: (edicionId, datos) => pedir(`/v1/panel/ediciones/${r(edicionId)}/trivias`, { method: 'POST', body: datos }),
    cambiarTrivia: (id, datos) => pedir(`/v1/panel/trivias/${r(id)}`, { method: 'PATCH', body: datos }),
    borrarTrivia: (id) => pedir(`/v1/panel/trivias/${r(id)}`, { method: 'DELETE' }),
    guardarSopa: (edicionId, datos) => pedir(`/v1/panel/ediciones/${r(edicionId)}/sopa`, { method: 'PUT', body: datos }),
    borrarSopa: (edicionId) => pedir(`/v1/panel/ediciones/${r(edicionId)}/sopa`, { method: 'DELETE' }),
    metricas: () => pedir('/v1/metricas/visitas'),
    personas: (q = '') => pedir(`/v1/panel/personas?q=${encodeURIComponent(q)}`),
    importarPersonas: (personas, reemplazar) => pedir('/v1/panel/personas', { method: 'POST', body: { personas, reemplazar } }),
    comentarios: (filtro = 'revisar') => pedir(`/v1/panel/comentarios?filtro=${encodeURIComponent(filtro)}`),
    moderar: (id, estado) => pedir(`/v1/panel/comentarios/${r(id)}`, { method: 'PATCH', body: { estado } }),

    // XMLHttpRequest en lugar de fetch para poder mostrar el avance de la subida.
    subirPdf(edicionId, archivo, alAvanzar = () => {}) {
      return new Promise((resolver, rechazar) => {
        const peticion = xhr();
        peticion.open('PUT', `${base}/v1/panel/ediciones/${r(edicionId)}/pdf`);
        for (const [k, v] of Object.entries(auth())) peticion.setRequestHeader(k, v);
        peticion.setRequestHeader('content-type', 'application/pdf');
        peticion.upload.onprogress = (ev) => ev.lengthComputable && alAvanzar(ev.loaded / ev.total);
        peticion.onerror = () => rechazar(new ErrorApi(0, 'Se perdió la conexión durante la subida'));
        peticion.onload = () => {
          let datos = null;
          try {
            datos = JSON.parse(peticion.responseText);
          } catch {
            /* respuesta sin JSON (por ejemplo, un proxy que corta archivos grandes) */
          }
          if (peticion.status === 413 && !datos) datos = { error: 'El PDF es más grande de lo que permite el servidor' };
          try {
            resolver(revisar(peticion.status, datos));
          } catch (err) {
            rechazar(err);
          }
        };
        peticion.send(archivo);
      });
    },
  };
}
