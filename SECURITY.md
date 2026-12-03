# Seguridad

Si encuentras una vulnerabilidad, **no abras un issue público**. Usa la opción
"Report a vulnerability" de la pestaña *Security* del repositorio en GitHub.

Respondemos en un plazo razonable y publicamos la corrección junto con el aviso.

## Puntos sensibles del diseño

- El token de la app móvil es de vida corta y se firma con una clave compartida (`APP_TOKEN_SECRET`). Nunca la subas al repositorio.
- Las métricas públicas guardan solo la ciudad aproximada, no la IP completa.
- Los comentarios no se exponen a lectores sin sesión.
