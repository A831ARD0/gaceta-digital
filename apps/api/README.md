# @gaceta/api

API REST de Gaceta Digital (Node.js + Fastify). Contrato completo en [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml).

| Método | Ruta | Sesión |
| --- | --- | --- |
| GET | `/health` | no |
| GET | `/v1/yo` | sí (id, región y nombre) |
| GET | `/v1/ediciones` | no |
| GET | `/v1/ediciones/:id/notas` | no |
| GET | `/v1/ediciones/:id/juegos` | no (sin la respuesta correcta) |
| GET | `/v1/buscar?q=` | no |
| GET | `/v1/notas/:id` | no (conteos de comentarios y reacciones) |
| GET / POST | `/v1/notas/:id/comentarios` | sí |
| POST | `/v1/notas/:id/reacciones` | sí |
| POST | `/v1/comentarios/:id/reportes` | sí (no el propio) |
| POST | `/v1/juegos/trivia/:id/respuesta` | no (con sesión suma puntos a la región) |
| GET | `/v1/juegos/ranking` | no |
| POST | `/v1/eventos` | no para `vista`/`pagina`; sí para `reaccion` |
| GET | `/v1/metricas/visitas` | panel (permiso `metricas`) |
| GET | `/v1/archivos/ediciones/:nombre` | no (PDF subidos desde el panel) |

### Panel editorial

Todas requieren la sesión del panel (`Authorization: Bearer <token>`), que se obtiene con `POST /v1/panel/sesion`. La sesión dura 8 horas; tras 10 intentos fallidos desde la misma IP se bloquea 15 minutos. Sin una `PANEL_CLAVE` válida (12 caracteres o más, distinta de la de ejemplo) todas responden 503.

Cada cuenta tiene un rol, y cada sección pide un permiso (403 si la cuenta no lo tiene):

| Rol | Permisos |
| --- | --- |
| `admin` | `ediciones`, `comentarios`, `personas`, `usuarios`, `bitacora`, `metricas` |
| `editor` | `ediciones`, `metricas` |
| `moderador` | `comentarios` |

`ediciones` cubre ediciones, PDF, notas, orden, trivia y sopa. Cada cambio que sale bien (y cada intento fallido de entrar) queda en la bitácora, que se conserva `BITACORA_DIAS` días (365 por defecto; lo más viejo se borra al arrancar y una vez al día; 0 no borra nunca); las descripciones viven en `src/lib/bitacora.js` y la API no arranca si una ruta del panel que cambia datos no tiene la suya. La cuenta y su rol se leen en cada petición: desactivar o cambiar el rol aplica de inmediato, y cambiar la contraseña cierra las demás sesiones. `PANEL_CLAVE` firma las sesiones y, solo mientras no exista ninguna cuenta `admin` activa, sirve para entrar (sin `usuario`) y crear la primera. Para recuperar el acceso desde el servidor: `npm run panel:admin -- <usuario> "Nombre"` (requiere `DATABASE_URL`; pide la contraseña).

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/v1/panel/sesion` | Entra con `{ "usuario", "clave" }` (o solo `clave` con `PANEL_CLAVE` mientras no haya administración); devuelve `{ token, expira, cuenta }` |
| GET | `/v1/panel/yo` | Cuenta de la sesión con su rol y permisos |
| PUT | `/v1/panel/yo/contrasena` | Cambia la propia contraseña (`{ actual, nueva }`); devuelve una sesión nueva |
| GET / POST | `/v1/panel/usuarios` | Lista las cuentas y roles / crea una (`{ usuario, nombre, rol, contrasena }`) |
| GET | `/v1/panel/bitacora` | Quién hizo qué, de lo más nuevo a lo más viejo, de 50 en 50 (`?cuenta=<id>&tipo=<tipo>&antes=<siguiente>`) |
| PATCH | `/v1/panel/usuarios/:id` | Cambia `nombre`, `rol`, `activo` o `contrasena` (409 si dejaría sin administración) |
| GET / POST | `/v1/panel/ediciones` | Lista todas (también borradores) / crea un borrador |
| GET / PATCH / DELETE | `/v1/panel/ediciones/:id` | Detalle con notas y juegos / cambia datos o `estado` / borra (solo borradores) |
| PUT | `/v1/panel/ediciones/:id/pdf` | Sube el PDF (`content-type: application/pdf`, máximo `MAX_PDF_MB`) |
| POST | `/v1/panel/ediciones/:id/notas` | Agrega una nota |
| PATCH / DELETE | `/v1/panel/notas/:id` | Edita / borra una nota |
| POST | `/v1/panel/ediciones/:id/trivias` | Agrega una pregunta |
| PATCH / DELETE | `/v1/panel/trivias/:id` | Edita / borra una pregunta |
| PUT | `/v1/panel/ediciones/:id/orden` | Cambia el orden de las notas y preguntas (`{ notas, trivias }` con todos los ids; 409 si la lista cambió) |
| PUT / DELETE | `/v1/panel/ediciones/:id/sopa` | Guarda / quita la sopa de letras |
| GET | `/v1/panel/personas?q=` | Busca en el directorio (máximo 50) y da el total |
| POST | `/v1/panel/personas` | Importa `{ personas: [{ id, nombre, region }], reemplazar }` (hasta 20 000) |
| GET | `/v1/panel/comentarios?filtro=` | Cola de moderación (`revisar`, `ocultos`, `publicados`, `todos`) con conteo de pendientes y reportados |
| PATCH | `/v1/panel/comentarios/:id` | `{ "estado": "publicado" \| "oculto" }`; resuelve sus reportes |

Las ediciones nacen como **borrador**: no aparecen en ninguna ruta pública (ni sus notas, búsquedas o juegos) hasta publicarlas, y para publicar hace falta el PDF. Para borrar una edición publicada, primero se pasa a borrador.

### Moderación de comentarios

- `MODERACION=posterior` (por defecto): los comentarios se publican al enviarse. `MODERACION=previa`: esperan la aprobación del panel; mientras tanto solo su autor los ve, marcados como pendientes, y no cuentan en `totalComentarios`.
- Cada lector puede reportar una vez un comentario ajeno. Al llegar a `REPORTES_PARA_OCULTAR` reportes (3 por defecto; 0 lo desactiva) el comentario se oculta hasta que el panel lo revise.
- Los comentarios ocultos no se ven en ninguna ruta pública, ni para su autor.

### Nombres de los autores

Cada comentario guarda el `nombre` que trae el token al escribirse. Al mostrarlo, manda el nombre del directorio de personas (`personas`, importado desde el panel); si la persona no está, se usa el del token y, al final, su id. Así, corregir el directorio corrige el nombre en todos sus comentarios.

La región funciona al revés: manda la del token y, si no viene, se usa la del directorio. Esa región es la que suma puntos de trivia en el ranking y la que queda en los eventos de lectura y reacciones. Los puntos se asignan a la región que tenía la persona al responder; cambiarla después no mueve puntos ya ganados.

Los PDF se guardan en `ARCHIVOS_DIR` (por defecto `./archivos`; en Docker, el volumen `archivos`) con un nombre aleatorio, y se borran al reemplazarlos o al borrar la edición.

## Almacenamiento

- **Con `DATABASE_URL`**: PostgreSQL. Al arrancar aplica las migraciones de `src/db/migraciones/` que falten, en orden y cada una en su transacción (un candado evita que dos réplicas migren a la vez). Con `DATOS_EJEMPLO=true` carga la edición ficticia si la base no tiene ediciones.
- **Sin `DATABASE_URL`**: memoria, con el contenido de ejemplo. Solo para desarrollo; todo se pierde al reiniciar.

Para cambiar el esquema, agrega un archivo nuevo (`005-...sql`); nunca edites una migración ya publicada.

La búsqueda usa la extensión `unaccent` de PostgreSQL (incluida en la imagen oficial; la migración la crea).

## Pruebas

```bash
npm test -w @gaceta/api
```

Las pruebas de la API corren contra memoria y, si defines `TEST_DATABASE_URL`, también contra PostgreSQL. **Esa base se borra en cada prueba**: usa una exclusiva para pruebas.

```bash
docker run -d --rm --name gaceta-pg-pruebas -e POSTGRES_PASSWORD=pruebas -e POSTGRES_DB=gaceta_test -p 55432:5432 postgres:17-alpine
```

```bash
TEST_DATABASE_URL=postgres://postgres:pruebas@localhost:55432/gaceta_test npm test -w @gaceta/api
```

El CI de GitHub levanta un PostgreSQL y corre ambas versiones.
