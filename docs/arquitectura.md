# Arquitectura

## Componentes

| Componente | Qué hace |
| --- | --- |
| Visor (`apps/visor`) | Lectura hojeable, notas, juegos y archivo. Funciona sin cuenta y sin conexión (app y últimas 3 ediciones abiertas). |
| Panel (`apps/panel`) | Publicación de ediciones (borrador → publicada), PDF, notas, trivia, sopa de letras, moderación, directorio de personas, cuentas con roles (administración, edición, moderación) y bitácora de cambios. |
| API (`apps/api`) | Ediciones, notas, eventos de lectura, comentarios y reacciones. |
| Base de datos | PostgreSQL: contenido, eventos y métricas agregadas. |

## Acceso y medición

| Cómo llega el lector | Qué se sabe | Qué puede hacer |
| --- | --- | --- |
| Enlace público | Visita anónima, ciudad aproximada, dispositivo | Leer y hojear; ve cuántos comentarios hay |
| Inicio de sesión web de la organización (`loginUrl` del visor, que regresa con un token) | Quién y cuándo | Leer, reaccionar, comentar, jugar |
| Dentro de la app móvil (token firmado) | Quién, región y cuándo | Leer, reaccionar, comentar, jugar |

## Integración sin dependencia

- API REST documentada con OpenAPI (`docs/api/openapi.yaml`).
- Token firmado desde la app móvil de la organización (ver [integración](integracion-app-movil.md)).
- Directorio de personal por CSV desde el panel, o por la API.

## Ideas a futuro

No están hechas; las contribuciones son bienvenidas:

- Webhooks de eventos (lectura identificada, reacción, comentario) firmados con HMAC.
- Avisos por correo o notificaciones push al publicar una edición.
- Exportación de métricas a herramientas de BI.
- Insertar el visor dentro de intranets.
