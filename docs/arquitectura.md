# Arquitectura

## Componentes

| Componente | Qué hace |
| --- | --- |
| Visor (`apps/visor`) | Lectura hojeable, notas, juegos y archivo. Funciona sin cuenta y sin conexión (app y últimas 3 ediciones abiertas). |
| Panel (`apps/panel`) | Publicación de ediciones (borrador → publicada), PDF, notas, trivia, sopa de letras, moderación, directorio de personas, cuentas con roles (administración, edición, moderación) y bitácora de cambios. |
| API (`apps/api`) | Ediciones, notas, eventos de lectura, comentarios y reacciones. |
| Base de datos | PostgreSQL: contenido, eventos y métricas agregadas. |
| Avisos | Correo y notificaciones push. Sin WhatsApp. |

## Acceso y medición

| Cómo llega el lector | Qué se sabe | Qué puede hacer |
| --- | --- | --- |
| Enlace público | Visita anónima, ciudad aproximada, dispositivo | Leer y hojear; ve cuántos comentarios hay |
| Inicio de sesión web (OIDC/SAML) | Quién y cuándo | Leer, reaccionar, comentar, jugar |
| Dentro de la app móvil (token firmado) | Quién, región y cuándo | Leer, reaccionar, comentar, jugar |

## Integración sin dependencia

- API REST documentada con OpenAPI.
- Webhooks de eventos (lectura identificada, reacción, comentario) firmados con HMAC.
- Token firmado desde la app móvil de la organización.
- OIDC/SAML para el inicio de sesión web.
- Directorio de personal por CSV o API.
- Exportación de métricas a herramientas de BI.
- Embed del visor en intranets.

## Plan de trabajo

1. **Fase 1:** visor, métricas públicas, API, token de la app móvil.
2. **Fase 2:** comentarios, reacciones, moderación y panel editorial.
3. **Fase 3:** juegos, avisos, webhooks y exportación a BI.
