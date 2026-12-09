const verdadero = (v) => ['1', 'true', 'si', 'sí', 'yes'].includes(String(v ?? '').trim().toLowerCase());

const enteroNoNegativo = (v, defecto) => (/^\d+$/.test(String(v ?? '').trim()) ? Number(v) : defecto);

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
    // Clave del panel editorial (mínimo 12 caracteres). Vacía: el panel queda desactivado.
    panelClave: env.PANEL_CLAVE ?? '',
    // Carpeta donde se guardan los PDF que sube el panel.
    archivosDir: env.ARCHIVOS_DIR || './archivos',
    maxPdfMb: Number(env.MAX_PDF_MB) > 0 ? Number(env.MAX_PDF_MB) : 100,
    // Moderación de comentarios: 'posterior' (se publican al enviarse) o 'previa' (esperan aprobación).
    moderacion: env.MODERACION === 'previa' ? 'previa' : 'posterior',
    // Reportes de lectores que ocultan un comentario hasta revisarlo (0 = nunca automático).
    reportesParaOcultar: enteroNoNegativo(env.REPORTES_PARA_OCULTAR, 3),
    // Días que se conserva la bitácora del panel; lo más viejo se borra solo (0 = no borrar nunca).
    bitacoraDias: enteroNoNegativo(env.BITACORA_DIAS, 365),
    orgName: env.ORG_NAME ?? 'Mi organización',
    pubName: env.PUB_NAME ?? 'Gaceta',
  };
}
