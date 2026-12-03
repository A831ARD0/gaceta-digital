# @gaceta/api

API REST de Gaceta Digital (Node.js + Fastify). Contrato en [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml).

| Método | Ruta | Sesión |
| --- | --- | --- |
| GET | `/health` | no |
| GET | `/v1/ediciones` | no |
| GET | `/v1/notas/:id` | no (solo el conteo de comentarios) |
| GET | `/v1/notas/:id/comentarios` | sí |
| POST | `/v1/eventos` | no para `vista`/`pagina`; sí para `reaccion` |
| GET | `/v1/metricas/visitas` | no (por definir permisos) |

El almacenamiento es en memoria por ahora; la siguiente etapa lo pasa a PostgreSQL.
