export class ErrorApi extends Error {
  constructor(status, mensaje) {
    super(mensaje || `La API respondió ${status}`);
    this.status = status;
  }
}

export function createApi({ base = '', sesion, fetchFn = (...a) => fetch(...a) }) {
  const headers = (extra = {}) => {
    const h = { ...extra };
    if (sesion?.token) h.authorization = `Bearer ${sesion.token}`;
    return h;
  };

  async function pedir(ruta, { method = 'GET', body } = {}) {
    const res = await fetchFn(`${base}${ruta}`, {
      method,
      headers: headers(body === undefined ? {} : { 'content-type': 'application/json' }),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const datos = await res.json().catch(() => null);
    if (!res.ok) throw new ErrorApi(res.status, datos?.error);
    return datos;
  }
  const ruta = (...partes) => partes.map(encodeURIComponent).join('/');

  return {
    ediciones: async () => (await pedir('/v1/ediciones')).data,
    notas: async (edicionId) => (await pedir(`/v1/ediciones/${ruta(edicionId)}/notas`)).data,
    nota: (id) => pedir(`/v1/notas/${ruta(id)}`),
    comentarios: async (id) => (await pedir(`/v1/notas/${ruta(id)}/comentarios`)).data,
    comentar: (id, texto) => pedir(`/v1/notas/${ruta(id)}/comentarios`, { method: 'POST', body: { texto } }),
    reportar: (comentarioId) => pedir(`/v1/comentarios/${ruta(comentarioId)}/reportes`, { method: 'POST' }),
    reaccionar: (id, tipo) => pedir(`/v1/notas/${ruta(id)}/reacciones`, { method: 'POST', body: { tipo } }),
    juegos: (edicionId) => pedir(`/v1/ediciones/${ruta(edicionId)}/juegos`),
    responder: (triviaId, opcion) =>
      pedir(`/v1/juegos/trivia/${ruta(triviaId)}/respuesta`, { method: 'POST', body: { opcion } }),
    ranking: async () => (await pedir('/v1/juegos/ranking')).data,
    buscar: async (q) => (await pedir(`/v1/buscar?q=${encodeURIComponent(q)}`)).data,

    // Sin sesión (o con el token vencido) devuelve null.
    async yo() {
      if (!sesion?.token) return null;
      try {
        return await pedir('/v1/yo');
      } catch {
        return null;
      }
    },

    // Las métricas nunca deben interrumpir la lectura: los errores se ignoran.
    async evento(datos) {
      try {
        await fetchFn(`${base}/v1/eventos`, {
          method: 'POST',
          keepalive: true,
          headers: headers({ 'content-type': 'application/json' }),
          body: JSON.stringify(datos),
        });
      } catch {
        /* sin conexión: se pierde el evento, la lectura sigue */
      }
    },
  };
}
