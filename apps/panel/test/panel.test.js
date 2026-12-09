import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, createSesion, ErrorApi } from '../src/api.js';
import { contrasenaAleatoria, leerCsvPersonas, mergeConfig, palabrasDeTexto, textoDeParrafos } from '../src/formato.js';

const almacen = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
const respuesta = (status, cuerpo) => ({ status, ok: status >= 200 && status < 300, json: async () => cuerpo });

test('la sesión guardada caduca sola', () => {
  const a = almacen();
  const s = createSesion(a);
  s.guardar({ token: 't', expira: Math.floor(Date.now() / 1000) + 60 });
  assert.equal(s.token, 't');
  s.guardar({ token: 't', expira: Math.floor(Date.now() / 1000) - 1 });
  assert.equal(s.token, null);
});

test('entra, manda el token y lo olvida si la API responde 401', async () => {
  const sesion = createSesion(almacen());
  const pedidas = [];
  let caducada = false;
  const respuestas = [
    respuesta(200, { token: 'abc', expira: Math.floor(Date.now() / 1000) + 60, cuenta: { nombre: 'Ana', permisos: ['ediciones'] } }),
    respuesta(200, { data: [] }),
    respuesta(401, { error: 'La sesión del panel caducó' }),
  ];
  const api = createApi({
    sesion,
    alCaducar: () => (caducada = true),
    fetchFn: async (url, op) => {
      pedidas.push({ url, op });
      return respuestas.shift();
    },
  });
  await api.entrar('Ana', 'clave');
  assert.deepEqual(JSON.parse(pedidas[0].op.body), { usuario: 'Ana', clave: 'clave' });
  assert.equal(sesion.cuenta.nombre, 'Ana');
  assert.equal(sesion.puede('ediciones'), true);
  assert.equal(sesion.puede('usuarios'), false);
  assert.deepEqual(await api.ediciones(), []);
  assert.equal(pedidas[1].op.headers.authorization, 'Bearer abc');
  await assert.rejects(api.edicion('x/y'), (err) => err instanceof ErrorApi && err.status === 401);
  assert.equal(pedidas[2].url, '/v1/panel/ediciones/x%2Fy');
  assert.equal(caducada, true);
  assert.equal(sesion.token, null);
});

test('la subida del PDF informa avance y errores del servidor', async () => {
  const sesion = createSesion(almacen());
  sesion.guardar({ token: 'abc', expira: Math.floor(Date.now() / 1000) + 60 });
  const falso = (status, texto) => () => {
    const x = {
      upload: {},
      cabeceras: {},
      open: (m, u) => Object.assign(x, { m, u }),
      setRequestHeader: (k, v) => (x.cabeceras[k] = v),
      send: () => {
        x.upload.onprogress({ lengthComputable: true, loaded: 5, total: 10 });
        Object.assign(x, { status, responseText: texto });
        x.onload();
      },
    };
    return x;
  };
  const avances = [];
  const bien = createApi({ sesion, xhr: falso(200, '{"pdfUrl":"/v1/archivos/ediciones/a.pdf"}') });
  assert.equal((await bien.subirPdf('ed', {}, (p) => avances.push(p))).pdfUrl, '/v1/archivos/ediciones/a.pdf');
  assert.deepEqual(avances, [0.5]);
  const grande = createApi({ sesion, xhr: falso(413, '<html>Request Entity Too Large</html>') });
  await assert.rejects(grande.subirPdf('ed', {}), /más grande/);
});

test('convierte párrafos y palabras', () => {
  assert.equal(textoDeParrafos(['Uno', 'Dos']), 'Uno\n\nDos');
  assert.deepEqual(palabrasDeTexto('Gaceta, equipo\nfamilia;  salud '), ['Gaceta', 'equipo', 'familia', 'salud']);
});

test('la configuración ignora colores y direcciones inválidas', () => {
  const c = mergeConfig({ primary: 'red; x', visorUrl: 'javascript:alert(1)', orgName: ' Org ' });
  assert.equal(c.primary, '#24527A');
  assert.equal(c.visorUrl, '');
  assert.equal(c.orgName, 'Org');
  assert.equal(mergeConfig({ visorUrl: 'https://gaceta.ejemplo.org/' }).visorUrl, 'https://gaceta.ejemplo.org');
});

test('lee el directorio desde CSV con comas, punto y coma y comillas', () => {
  const coma = leerCsvPersonas('\uFEFFId,Nombre completo,Región\r\ne-1,"López, Ana",Norte\r\ne-2,Beto Ruiz,\r\n\r\n,Sin id,Sur\n');
  assert.deepEqual(coma.personas, [
    { id: 'e-1', nombre: 'López, Ana', region: 'Norte' },
    { id: 'e-2', nombre: 'Beto Ruiz', region: null },
  ]);
  assert.equal(coma.errores.length, 1);
  const puntoYComa = leerCsvPersonas('numero;nombre\n7;"Carla ""Cari"" Díaz"');
  assert.deepEqual(puntoYComa.personas, [{ id: '7', nombre: 'Carla "Cari" Díaz', region: null }]);
  assert.match(leerCsvPersonas('a,b\n1,2').errores[0], /columnas/);
});

test('la contraseña al azar tiene 12 caracteres legibles en grupos de 4', () => {
  const c = contrasenaAleatoria();
  assert.match(c, /^[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}$/);
  assert.notEqual(contrasenaAleatoria(), c);
  assert.equal(contrasenaAleatoria((n) => new Uint32Array(n)), 'aaaa-aaaa-aaaa');
});

test('la bitácora se lee como frases', async () => {
  const { fraseBitacora, enlaceBitacora, plazoBitacora } = await import('../src/bitacora.js');
  assert.deepEqual([365, 730, 90, 45, 0, undefined].map(plazoBitacora), ['un año', '2 años', '3 meses', '45 días', null, null]);
  const b = (accion, extra = {}) => ({ accion, cuentaNombre: 'Ana', titulo: 'Marzo', tipo: accion.split('.')[0], objetoId: 'ed-1', ...extra });
  assert.deepEqual(fraseBitacora(b('edicion.publicar')), { quien: 'Ana', que: 'publicó la edición «Marzo»' });
  assert.equal(fraseBitacora(b('nota.editar', { detalle: { campos: ['titulo', 'cuerpo', 'pagina'] } })).que, 'editó la nota «Marzo» (título, texto y página)');
  assert.equal(
    fraseBitacora(b('usuario.editar', { titulo: 'Beto (beto)', detalle: { rol: 'moderador', contrasena: true } })).que,
    'editó la cuenta de Beto (beto): le cambió el rol a Moderación y le restableció la contraseña',
  );
  assert.equal(fraseBitacora(b('sesion.fallo', { cuentaNombre: null, titulo: 'ana' })).quien, 'Alguien');
  assert.equal(fraseBitacora(b('edicion.orden', { detalle: { notas: true, trivias: false } })).que, 'cambió el orden de las notas de la edición «Marzo»');
  assert.equal(
    fraseBitacora(b('comentario.ocultar', { titulo: 'Torneo', detalle: { autor: 'u-1', autorNombre: 'Carla' } })).que,
    'ocultó un comentario de Carla en la nota «Torneo»',
  );
  assert.equal(fraseBitacora(b('comentario.publicar', { titulo: null, detalle: { autor: 'u-1' } })).que, 'publicó un comentario de u-1');
  assert.equal(enlaceBitacora(b('edicion.publicar')), '#/edicion/ed-1');
  assert.equal(enlaceBitacora(b('edicion.borrar')), null);
  assert.equal(enlaceBitacora(b('nota.borrar', { detalle: { edicionId: 'ed 2' } })), '#/edicion/ed%202');
});
