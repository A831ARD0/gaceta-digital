// Configuración de la instancia: se lee en tiempo de ejecución desde /config.json,
// así cada organización cambia nombre y colores sin recompilar el visor.
export const DEFAULTS = Object.freeze({
  orgName: 'Mi organización',
  pubName: 'Gaceta',
  primary: '#24527A',
  accent: '#E9A23B',
  apiUrl: '',
  // Dirección del inicio de sesión web (OIDC/SAML) de la organización. Debe volver al visor con #token=.
  loginUrl: '',
});

const COLOR = /^#[0-9a-f]{3,8}$/i;
const URL_SEGURA = /^(https?:\/\/|\/(?!\/))/i;

export function mergeConfig(raw) {
  const cfg = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return cfg;
  for (const key of ['orgName', 'pubName', 'apiUrl']) {
    if (typeof raw[key] === 'string') cfg[key] = raw[key].trim();
  }
  for (const key of ['primary', 'accent']) {
    if (typeof raw[key] === 'string' && COLOR.test(raw[key])) cfg[key] = raw[key];
  }
  if (typeof raw.loginUrl === 'string' && URL_SEGURA.test(raw.loginUrl.trim())) cfg.loginUrl = raw.loginUrl.trim();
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
