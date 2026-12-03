import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

// PDF de las ediciones guardados en disco. El nombre lleva una parte aleatoria,
// así la URL de un borrador no se adivina y el archivo se puede cachear para siempre.
export const PREFIJO_URL = '/v1/archivos/ediciones/';
export const NOMBRE_VALIDO = /^[a-z0-9-]{1,120}\.pdf$/;
const MAGIA_PDF = Buffer.from('%PDF-');

export class ErrorArchivo extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

const carpeta = (config) => resolve(config.archivosDir ?? './archivos', 'ediciones');

export function rutaArchivo(config, nombre) {
  if (!NOMBRE_VALIDO.test(nombre)) return null;
  return join(carpeta(config), nombre);
}

// Revisa tamaño y firma del PDF mientras lo escribe, sin cargarlo entero en memoria.
function vigilante(maxBytes) {
  let total = 0;
  let inicio = Buffer.alloc(0);
  return new Transform({
    transform(trozo, _cod, listo) {
      total += trozo.length;
      if (total > maxBytes) return listo(new ErrorArchivo(413, `El PDF pasa del límite de ${Math.round(maxBytes / 1048576)} MB`));
      if (inicio.length < MAGIA_PDF.length) {
        inicio = Buffer.concat([inicio, trozo]).subarray(0, MAGIA_PDF.length);
        if (inicio.length === MAGIA_PDF.length && !inicio.equals(MAGIA_PDF)) {
          return listo(new ErrorArchivo(415, 'El archivo no es un PDF'));
        }
      }
      listo(null, trozo);
    },
    flush(listo) {
      if (total === 0 || inicio.length < MAGIA_PDF.length) return listo(new ErrorArchivo(415, 'El archivo no es un PDF'));
      listo();
    },
  });
}

export async function guardarPdf(config, edicionId, flujo) {
  const dir = carpeta(config);
  await mkdir(dir, { recursive: true });
  const nombre = `${edicionId}-${randomBytes(8).toString('hex')}.pdf`;
  const final = join(dir, nombre);
  const temporal = `${final}.parcial`;
  // La petición no entra al pipeline: si el PDF se rechaza, se deja de leer y se descarta
  // el resto en lugar de cortar la conexión, para que el cliente reciba el error.
  const revision = vigilante((config.maxPdfMb ?? 100) * 1048576);
  const fallo = (err) => revision.destroy(err);
  flujo.on('error', fallo);
  flujo.pipe(revision);
  try {
    await pipeline(revision, createWriteStream(temporal));
    await rename(temporal, final);
  } catch (err) {
    flujo.unpipe(revision);
    flujo.resume();
    await rm(temporal, { force: true });
    throw err;
  } finally {
    flujo.off('error', fallo);
  }
  return `${PREFIJO_URL}${nombre}`;
}

// Borra el PDF anterior solo si lo subió el panel (los de ejemplo viven en el visor).
export async function borrarPdf(config, url) {
  if (typeof url !== 'string' || !url.startsWith(PREFIJO_URL)) return;
  const ruta = rutaArchivo(config, url.slice(PREFIJO_URL.length));
  if (ruta) await rm(ruta, { force: true });
}

export async function abrirPdf(config, nombre) {
  const ruta = rutaArchivo(config, nombre);
  if (!ruta) return null;
  try {
    const info = await stat(ruta);
    if (!info.isFile()) return null;
    return { tamano: info.size, flujo: createReadStream(ruta) };
  } catch {
    return null;
  }
}
