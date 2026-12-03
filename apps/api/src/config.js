export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '0.0.0.0',
    appTokenSecret: env.APP_TOKEN_SECRET ?? '',
    orgName: env.ORG_NAME ?? 'Mi organización',
    pubName: env.PUB_NAME ?? 'Gaceta',
  };
}
