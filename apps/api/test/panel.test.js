import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { signToken } from '../src/lib/token.js';
import { motores } from './motores.js';

const CLAVE = 'clave-del-panel-de-prueba';
const PDF = Buffer.from('%PDF-1.4\n% prueba\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gaceta-panel-'));
});
after(() => rm(dir, { recursive: true, force: true }));

const configBase = () => ({ appTokenSecret: 'secreto-de-prueba', panelClave: CLAVE, archivosDir: dir, maxPdfMb: 1 });
const lector = () => {
  const iat = Math.floor(Date.now() / 1000);
  return `Bearer ${signToken({ sub: 'u-1', region: 'Norte', iat, exp: iat + 300 }, 'secreto-de-prueba')}`;
};

async function entrar(app) {
  const res = await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: CLAVE } });
  assert.equal(res.statusCode, 200);
  return { authorization: `Bearer ${res.json().token}` };
}

for (const motor of motores) {
  describe(`panel (${motor.nombre})`, () => {
    const nuevaApp = async (extra = {}) => buildApp({ config: { ...configBase(), ...extra }, store: await motor.crear() });

    test('sin PANEL_CLAVE válida el panel queda desactivado', async () => {
      for (const panelClave of ['', 'corta', 'cambia-esta-clave']) {
        const app = await nuevaApp({ panelClave });
        const res = await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: panelClave } });
        assert.equal(res.statusCode, 503);
      }
    });

    test('pide la clave y protege las rutas y las métricas', async () => {
      const app = await nuevaApp();
      assert.equal((await app.inject('/v1/panel/ediciones')).statusCode, 401);
      assert.equal((await app.inject('/v1/metricas/visitas')).statusCode, 401);
      const mala = await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: 'otra-clave-cualquiera' } });
      assert.equal(mala.statusCode, 401);
      // Un token del lector no abre el panel.
      assert.equal((await app.inject({ url: '/v1/panel/ediciones', headers: { authorization: lector() } })).statusCode, 401);
      const h = await entrar(app);
      assert.equal((await app.inject({ url: '/v1/panel/ediciones', headers: h })).statusCode, 200);
      assert.equal((await app.inject({ url: '/v1/metricas/visitas', headers: h })).statusCode, 200);
    });

    test('bloquea tras muchos intentos fallidos', async () => {
      const app = await nuevaApp();
      for (let i = 0; i < 10; i++) {
        await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: 'no' } });
      }
      const res = await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: CLAVE } });
      assert.equal(res.statusCode, 429);
    });

    test('una edición en borrador no se ve hasta publicarla', async () => {
      const app = await nuevaApp();
      const h = await entrar(app);
      const pide = (method, url, payload) => app.inject({ method, url, payload, headers: h });

      const ed = (await pide('POST', '/v1/panel/ediciones', { numero: 3, titulo: 'Edición nueva', publicadaEn: '2027-01-15' })).json();
      assert.equal(ed.estado, 'borrador');
      assert.match(ed.id, /^edicion-3-[0-9a-f]{6}$/);

      const nota = await pide('POST', `/v1/panel/ediciones/${ed.id}/notas`, {
        titulo: 'Año de logros',
        pagina: 4,
        seccion: 'Noticias',
        resumen: 'Resumen breve',
        cuerpo: 'Primer párrafo\ncon salto.\n\nSegundo párrafo.',
      });
      assert.equal(nota.statusCode, 201);
      assert.deepEqual(nota.json().cuerpo, ['Primer párrafo con salto.', 'Segundo párrafo.']);
      const notaId = nota.json().id;

      const trivia = await pide('POST', `/v1/panel/ediciones/${ed.id}/trivias`, {
        pregunta: '¿En qué página está la nota?',
        opciones: ['2', '4', '6'],
        correcta: 1,
      });
      assert.equal(trivia.statusCode, 201);
      const sopa = await pide('PUT', `/v1/panel/ediciones/${ed.id}/sopa`, { palabras: ['Año', 'logros', 'Equipo', 'año'] });
      assert.deepEqual(sopa.json().palabras, ['AÑO', 'LOGROS', 'EQUIPO']);

      // Mientras es borrador, el público no ve nada.
      assert.ok(!(await app.inject('/v1/ediciones')).json().data.some((e) => e.id === ed.id));
      assert.equal((await app.inject(`/v1/ediciones/${ed.id}/notas`)).statusCode, 404);
      assert.equal((await app.inject(`/v1/notas/${notaId}`)).statusCode, 404);
      assert.equal((await app.inject('/v1/buscar?q=logros')).json().data.length, 0);
      const resp = await app.inject({ method: 'POST', url: `/v1/juegos/trivia/${trivia.json().id}/respuesta`, payload: { opcion: 1 } });
      assert.equal(resp.statusCode, 404);

      // Publicar exige el PDF.
      assert.equal((await pide('PATCH', `/v1/panel/ediciones/${ed.id}`, { estado: 'publicada' })).statusCode, 409);
      const noPdf = await app.inject({
        method: 'PUT',
        url: `/v1/panel/ediciones/${ed.id}/pdf`,
        payload: Buffer.from('hola, no soy un PDF'),
        headers: { ...h, 'content-type': 'application/pdf' },
      });
      assert.equal(noPdf.statusCode, 415);
      const subida = await app.inject({
        method: 'PUT',
        url: `/v1/panel/ediciones/${ed.id}/pdf`,
        payload: PDF,
        headers: { ...h, 'content-type': 'application/pdf' },
      });
      assert.equal(subida.statusCode, 200);
      const { pdfUrl } = subida.json();
      assert.match(pdfUrl, /^\/v1\/archivos\/ediciones\/edicion-3-[0-9a-f]{6}-[0-9a-f]{16}\.pdf$/);
      const archivo = await app.inject(pdfUrl);
      assert.equal(archivo.statusCode, 200);
      assert.equal(archivo.headers['content-type'], 'application/pdf');
      assert.deepEqual(archivo.rawPayload, PDF);

      assert.equal((await pide('PATCH', `/v1/panel/ediciones/${ed.id}`, { estado: 'publicada' })).json().estado, 'publicada');
      const [primera] = (await app.inject('/v1/ediciones')).json().data;
      assert.equal(primera.id, ed.id);
      assert.equal(primera.estado, undefined);
      assert.equal((await app.inject(`/v1/notas/${notaId}`)).json().titulo, 'Año de logros');
      assert.equal((await app.inject('/v1/buscar?q=ano de logros')).json().data.length, 1);
      const juegos = (await app.inject(`/v1/ediciones/${ed.id}/juegos`)).json();
      assert.equal(juegos.trivia[0].correcta, undefined);
      assert.deepEqual(juegos.sopa.palabras, ['AÑO', 'LOGROS', 'EQUIPO']);

      // Una edición publicada no se borra; primero vuelve a borrador.
      assert.equal((await pide('DELETE', `/v1/panel/ediciones/${ed.id}`)).statusCode, 409);
      await pide('PATCH', `/v1/panel/ediciones/${ed.id}`, { estado: 'borrador' });
      assert.equal((await pide('DELETE', `/v1/panel/ediciones/${ed.id}`)).statusCode, 204);
      assert.equal((await app.inject(pdfUrl)).statusCode, 404);
      assert.equal((await pide('GET', `/v1/panel/ediciones/${ed.id}`)).statusCode, 404);
    });

    test('reemplazar el PDF borra el anterior', async () => {
      const app = await nuevaApp();
      const sesion = await entrar(app);
      const h = { ...sesion, 'content-type': 'application/pdf' };
      const ed = (
        await app.inject({ method: 'POST', url: '/v1/panel/ediciones', headers: sesion, payload: { titulo: 'Otra', publicadaEn: '2027-02-01' } })
      ).json();
      const antes = (await app.inject({ method: 'PUT', url: `/v1/panel/ediciones/${ed.id}/pdf`, payload: PDF, headers: h })).json();
      const despues = (await app.inject({ method: 'PUT', url: `/v1/panel/ediciones/${ed.id}/pdf`, payload: PDF, headers: h })).json();
      assert.notEqual(antes.pdfUrl, despues.pdfUrl);
      assert.equal((await app.inject(antes.pdfUrl)).statusCode, 404);
      assert.equal((await app.inject(despues.pdfUrl)).statusCode, 200);
    });

    test('rechaza PDF demasiado grandes sin dejar archivos a medias', async () => {
      const app = await nuevaApp({ maxPdfMb: 0.001 });
      const sesion = await entrar(app);
      const h = { ...sesion, 'content-type': 'application/pdf' };
      const ed = (
        await app.inject({ method: 'POST', url: '/v1/panel/ediciones', headers: sesion, payload: { titulo: 'Grande', publicadaEn: '2027-02-01' } })
      ).json();
      const grande = Buffer.concat([PDF, Buffer.alloc(4096, 32)]);
      const res = await app.inject({ method: 'PUT', url: `/v1/panel/ediciones/${ed.id}/pdf`, payload: grande, headers: h });
      assert.equal(res.statusCode, 413);
      const restos = (await readdir(join(dir, 'ediciones'))).filter((n) => n.startsWith(ed.id));
      assert.deepEqual(restos, []);
    });

    test('valida lo que se captura', async () => {
      const app = await nuevaApp();
      const h = await entrar(app);
      const pide = (method, url, payload) => app.inject({ method, url, payload, headers: h });
      assert.equal((await pide('POST', '/v1/panel/ediciones', { titulo: 'X', publicadaEn: '2027-02-30' })).statusCode, 400);
      assert.equal((await pide('POST', '/v1/panel/ediciones', { publicadaEn: '2027-02-01' })).statusCode, 400);
      const t = await pide('POST', '/v1/panel/ediciones/ed-001/trivias', { pregunta: '¿?', opciones: ['a', 'b'], correcta: 3 });
      assert.equal(t.statusCode, 400);
      assert.equal((await pide('PUT', '/v1/panel/ediciones/ed-001/sopa', { palabras: ['uno', 'dos'] })).statusCode, 400);
      assert.equal((await pide('PATCH', '/v1/panel/notas/no-existe', { titulo: 'x' })).statusCode, 404);
      assert.equal((await pide('PATCH', '/v1/panel/ediciones/ed-001', { estado: 'otro' })).statusCode, 400);
    });

    test('edita y borra notas y preguntas de una edición publicada', async () => {
      const app = await nuevaApp();
      const h = await entrar(app);
      const pide = (method, url, payload) => app.inject({ method, url, payload, headers: h });
      const cambio = await pide('PATCH', '/v1/panel/notas/salud', { titulo: 'Salud y bienestar', region: '' });
      assert.equal(cambio.statusCode, 200);
      assert.equal(cambio.json().titulo, 'Salud y bienestar');
      assert.equal(cambio.json().region, null);
      assert.equal((await app.inject('/v1/notas/salud')).json().titulo, 'Salud y bienestar');

      // Cambiar la respuesta correcta revisa que siga entre las opciones existentes.
      assert.equal((await pide('PATCH', '/v1/panel/trivias/trivia-1', { correcta: 9 })).statusCode, 400);
      assert.equal((await pide('PATCH', '/v1/panel/trivias/trivia-1', { correcta: 0 })).json().correcta, 0);

      assert.equal((await pide('DELETE', '/v1/panel/notas/salud')).statusCode, 204);
      assert.equal((await app.inject('/v1/notas/salud')).statusCode, 404);
      assert.equal((await pide('DELETE', '/v1/panel/trivias/trivia-1')).statusCode, 204);
      assert.equal((await pide('DELETE', '/v1/panel/ediciones/ed-001/sopa')).statusCode, 204);
      const panel = (await pide('GET', '/v1/panel/ediciones/ed-001')).json();
      assert.ok(!panel.notas.some((n) => n.id === 'salud'));
      assert.deepEqual(panel.trivia.map((t) => t.id), ['trivia-2']);
      assert.equal(panel.sopa, null);
    });

    test('reordena notas y preguntas, y rechaza listas desactualizadas', async () => {
      const app = await nuevaApp();
      const h = await entrar(app);
      const ordenar = (payload, id = 'ed-001') =>
        app.inject({ method: 'PUT', url: `/v1/panel/ediciones/${id}/orden`, payload, headers: h });
      const publicas = async () => (await app.inject('/v1/ediciones/ed-001/notas')).json().data.map((n) => n.id);
      const preguntas = async () => (await app.inject('/v1/ediciones/ed-001/juegos')).json().trivia.map((t) => t.id);

      const antes = await publicas();
      assert.ok(antes.length >= 2);
      const invertidas = [...antes].reverse();
      const res = await ordenar({ notas: invertidas, trivias: ['trivia-2', 'trivia-1'] });
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.json().notas.map((n) => n.id), invertidas);
      // Los lectores ven el orden nuevo.
      assert.deepEqual(await publicas(), invertidas);
      assert.deepEqual(await preguntas(), ['trivia-2', 'trivia-1']);

      // Una nota nueva queda al final.
      const nueva = (await app.inject({ method: 'POST', url: '/v1/panel/ediciones/ed-001/notas', payload: { titulo: 'Al final' }, headers: h })).json();
      assert.deepEqual(await publicas(), [...invertidas, nueva.id]);

      // Si falta una nota, sobra otra o hay repetidas, no cambia nada.
      for (const notas of [invertidas, [...invertidas, nueva.id, 'otra'], [...invertidas, invertidas[0]]]) {
        assert.equal((await ordenar({ notas })).statusCode, 409);
      }
      assert.equal((await ordenar({ notas: 'no-es-lista' })).statusCode, 400);
      assert.equal((await ordenar({})).statusCode, 400);
      assert.equal((await ordenar({ notas: [] }, 'no-existe')).statusCode, 404);
      assert.deepEqual(await publicas(), [...invertidas, nueva.id]);
      assert.equal((await app.inject({ method: 'PUT', url: '/v1/panel/ediciones/ed-001/orden', payload: { notas: [] } })).statusCode, 401);
    });
  });
}
