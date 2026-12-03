// Sesión opcional. La app móvil abre el visor con #token=<jwt>; el fragmento
// nunca viaja al servidor ni queda en bitácoras. Lo leemos y lo borramos de la URL.
// La app puede renovar el token (vida corta) enviando:
//   window.postMessage({ type: 'gaceta:token', token }, origen)
export function tokenDesdeHash(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const token = params.get('token');
  params.delete('token');
  const resto = params.toString();
  return { token: token || null, hash: resto ? `#${resto}` : '' };
}

export function createSesion(win = globalThis.window) {
  let token = null;
  const leerHash = () => {
    const r = tokenDesdeHash(win.location.hash);
    if (!r.token) return;
    token = r.token;
    win.history?.replaceState(null, '', win.location.pathname + win.location.search + r.hash);
  };
  if (win?.location) {
    leerHash();
    win.addEventListener?.('hashchange', leerHash);
    win.addEventListener?.('message', (ev) => {
      if (ev.data?.type === 'gaceta:token' && typeof ev.data.token === 'string') token = ev.data.token;
    });
  }
  return {
    get token() {
      return token;
    },
    get identificado() {
      return Boolean(token);
    },
  };
}
