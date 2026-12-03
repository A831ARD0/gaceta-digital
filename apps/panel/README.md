# @gaceta/panel

Panel editorial de Gaceta Digital: crea ediciones, sube el PDF, captura notas, trivia y sopa de letras, y publica.

## Flujo

1. **Nueva edición:** número, título y fecha. Nace como **borrador** y no la ve nadie fuera del panel.
2. **PDF:** sube la revista exportada a PDF. El número de página de cada nota apunta a ese PDF.
3. **Notas, trivia y sopa:** se pueden agregar, editar y borrar en cualquier momento, también con la edición publicada. Las flechas ↑ ↓ cambian el orden en que aparecen las notas y las preguntas en la gaceta; las nuevas se agregan al final.
4. **Publicar:** la edición aparece en el visor. Para quitarla, pásala a borrador; solo los borradores se pueden borrar.

## Comentarios

La pestaña **Comentarios** reúne lo que espera revisión: comentarios pendientes (con `MODERACION=previa` en la API) y los reportados por lectores. Desde ahí se aprueban, se mantienen publicados, se ocultan o se restauran.

## Personas

La pestaña **Personas** importa el directorio de la organización desde un CSV (encabezados `id`, `nombre` y, opcional, `región`; acepta coma, punto y coma o tabulador). El `id` debe coincidir con el `sub` del token de la app. La región del directorio se usa en el ranking de trivia cuando el token de la app no la trae. Con «Reemplazar el directorio completo» se borra a quien no venga en el archivo; sin esa opción solo se agregan o actualizan personas.

## Configuración

- En la API: `PANEL_CLAVE` (12 caracteres o más). Sin ella el panel responde que está desactivado.
- En `public/config.json` (o montado en Docker sin recompilar):

| Clave | Para qué |
| --- | --- |
| `orgName`, `pubName`, `primary`, `accent` | Nombre y colores, igual que en el visor |
| `apiUrl` | Dirección de la API si no está en el mismo dominio (vacío: mismo dominio) |
| `visorUrl` | Dirección del visor, para el botón «Ver en la gaceta» y abrir los PDF de ejemplo |

## Seguridad

- La sesión dura 8 horas y vive en `sessionStorage`: se cierra al cerrar la pestaña. Cambiar `PANEL_CLAVE` cierra todas las sesiones.
- Tras 10 intentos fallidos desde una IP, la API bloquea el inicio de sesión 15 minutos.
- Publica el panel solo en la red interna o detrás de una VPN. El contenedor manda `noindex` y prohíbe mostrarlo dentro de otros sitios.
- Una sola clave compartida es el primer paso; usuarios y permisos por persona (OIDC) quedan pendientes.

## Desarrollo

```bash
PANEL_CLAVE=una-clave-larga-de-prueba npm run dev   # API, en la raíz
npm run dev:panel                                  # panel en http://localhost:5174
npm test -w @gaceta/panel
```
