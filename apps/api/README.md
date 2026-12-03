# @gaceta/api

API REST de Gaceta Digital (Node.js + Fastify). Contrato completo en [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml).

| Método | Ruta | Sesión |
| --- | --- | --- |
| GET | `/health` | no |
| GET | `/v1/yo` | sí |
| GET | `/v1/ediciones` | no |
| GET | `/v1/ediciones/:id/notas` | no |
| GET | `/v1/ediciones/:id/juegos` | no (sin la respuesta correcta) |
| GET | `/v1/buscar?q=` | no |
| GET | `/v1/notas/:id` | no (conteos de comentarios y reacciones) |
| GET / POST | `/v1/notas/:id/comentarios` | sí |
| POST | `/v1/notas/:id/reacciones` | sí |
| POST | `/v1/juegos/trivia/:id/respuesta` | no (con sesión suma puntos a la región) |
| GET | `/v1/juegos/ranking` | no |
| POST | `/v1/eventos` | no para `vista`/`pagina`; sí para `reaccion` |
| GET | `/v1/metricas/visitas` | no (por definir permisos) |

## Almacenamiento

- **Con `DATABASE_URL`**: PostgreSQL. Al arrancar aplica las migraciones de `src/db/migraciones/` que falten, en orden y cada una en su transacción (un candado evita que dos réplicas migren a la vez). Con `DATOS_EJEMPLO=true` carga la edición ficticia si la base no tiene ediciones.
- **Sin `DATABASE_URL`**: memoria, con el contenido de ejemplo. Solo para desarrollo; todo se pierde al reiniciar.

Para cambiar el esquema, agrega un archivo nuevo (`002-...sql`); nunca edites una migración ya publicada.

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
