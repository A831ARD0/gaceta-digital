const verdadero = (v) => ['1', 'true', 'si', 'sí', 'yes'].includes(String(v ?? '').trim().toLowerCase());

export function loadConfig(env = process.env) {
  const databaseUrl = env.DATABASE_URL ?? '';
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '0.0.0.0',
    appTokenSecret: env.APP_TOKEN_SECRET ?? '',
    // Sin DATABASE_URL la API guarda todo en memoria (solo para desarrollo y pruebas).
    databaseUrl,
    // Carga la edición ficticia de ejemplo si la base está vacía. En memoria siempre se usa.
    datosEjemplo: verdadero(env.DATOS_EJEMPLO),
    orgName: env.ORG_NAME ?? 'Mi organización',
    pubName: env.PUB_NAME ?? 'Gaceta',
  };
}
