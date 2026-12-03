export function createApi({ base = '', sesion, fetchFn = (...a) => fetch(...a) }) {
  const headers = (extra = {}) => {
    const h = { ...extra };
    if (sesion?.token) h.authorization = `Bearer ${sesion.token}`;
    return h;
  };

  return {
    async ediciones() {
      const res = await fetchFn(`${base}/v1/ediciones`, { headers: headers() });
      if (!res.ok) throw new Error(`La API respondió ${res.status}`);
      return (await res.json()).data;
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
