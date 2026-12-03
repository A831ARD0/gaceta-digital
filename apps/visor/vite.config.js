import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Arma /sw.js al compilar: las reglas de lectura sin conexión, el service worker y la
// lista de archivos de esta versión (con su huella, para borrar las versiones viejas).
export function armarServiceWorker({ reglas, sw, archivos }) {
  const lista = [...new Set(['/', '/index.html', ...archivos])].sort();
  const version = createHash('sha256').update(lista.join('\n')).digest('hex').slice(0, 12);
  const sinExports = reglas.replace(/^export /gm, '');
  return {
    version,
    codigo: `// Generado al compilar; no editar.\nconst VERSION = ${JSON.stringify(version)};\nconst ARCHIVOS_APP = ${JSON.stringify(lista)};\n\n${sinExports}\n${sw}`,
  };
}

const serviceWorker = () => ({
  name: 'gaceta-service-worker',
  apply: 'build',
  enforce: 'post',
  generateBundle(_opciones, bundle) {
    const archivos = Object.values(bundle)
      .map((f) => `/${f.fileName}`)
      .filter((f) => !f.endsWith('.map'));
    const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
    const { codigo } = armarServiceWorker({ reglas: leer('./src/sin-conexion/reglas.js'), sw: leer('./src/sin-conexion/sw.js'), archivos });
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: codigo });
  },
});

// En desarrollo, las llamadas a /v1 van a la API local (npm run dev en la raíz).
// `npm run preview` sirve lo compilado (con service worker) en http://localhost:4173.
export default defineConfig({
  plugins: [serviceWorker()],
  server: {
    port: Number(process.env.PORT) || 5173,
    proxy: { '/v1': 'http://localhost:3000' },
  },
  preview: {
    port: Number(process.env.PORT) || 4173,
    proxy: { '/v1': 'http://localhost:3000' },
  },
  build: { target: 'es2022' },
});
