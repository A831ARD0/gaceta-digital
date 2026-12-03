// Configuración de la instancia: se lee en tiempo de ejecución desde /config.json,
// así cada organización cambia nombre y colores sin recompilar el visor.
export const DEFAULTS = Object.freeze({
  orgName: 'Mi organización',
  pubName: 'Gaceta',
  primary: '#24527A',
  accent: '#E9A23B',
  apiUrl: '',
});

const COLOR = /^#[0-9a-f]{3,8}$/i;

export function mergeConfig(raw) {
  const cfg = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return cfg;
  for (const key of ['orgName', 'pubName', 'apiUrl']) {
    if (typeof raw[key] === 'string') cfg[key] = raw[key].trim();
  }
  for (const key of ['primary', 'accent']) {
    if (typeof raw[key] === 'string' && COLOR.test(raw[key])) cfg[key] = raw[key];
  }
  cfg.apiUrl = cfg.apiUrl.replace(/\/+$/, '');
  return cfg;
}

export async function loadConfig(fetchFn = fetch) {
  try {
    const res = await fetchFn('/config.json', { cache: 'no-cache' });
    return mergeConfig(res.ok ? await res.json() : null);
  } catch {
    return mergeConfig(null);
  }
}
