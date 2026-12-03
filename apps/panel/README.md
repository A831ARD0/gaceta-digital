# @gaceta/panel

Panel editorial de Gaceta Digital: crea ediciones, sube el PDF, captura notas, trivia y sopa de letras, y publica.

## Flujo

1. **Nueva edición:** número, título y fecha. Nace como **borrador** y no la ve nadie fuera del panel.
2. **PDF:** sube la revista exportada a PDF. El número de página de cada nota apunta a ese PDF.
3. **Notas, trivia y sopa:** se pueden agregar, editar y borrar en cualquier momento, también con la edición publicada. Las flechas ↑ ↓ cambian el orden en que aparecen las notas y las preguntas en la gaceta; las nuevas se agregan al final.
4. **Publicar:** la edición aparece en el visor. Para quitarla, pásala a borrador; solo los borradores se pueden borrar.

## Usuarios y roles

Cada persona entra con su usuario y contraseña. Su rol decide qué secciones ve:

| Rol | Puede |
| --- | --- |
| Administración | Todo: ediciones, comentarios, personas, usuarios, bitácora y métricas |
| Edición | Ediciones, notas, juegos y métricas |
| Moderación | Solo comentarios |

- **Primera vez:** mientras no exista ninguna cuenta de administración, se entra dejando el usuario vacío y escribiendo la clave del servidor (`PANEL_CLAVE`). En **Usuarios** se crea la primera cuenta de administración; en ese momento la clave deja de servir para entrar.
- **Altas:** el panel propone una contraseña al azar y la muestra una sola vez para compartirla. Cada quien la cambia en **Mi cuenta** (su nombre, arriba a la derecha).
- **Cambios:** cambiar el rol o desactivar una cuenta aplica en la siguiente acción de esa persona. «Nueva contraseña» genera otra y cierra sus sesiones abiertas.
- Siempre debe quedar al menos una cuenta de administración activa.
- **Si nadie de administración puede entrar**, desde el servidor (con `DATABASE_URL`) se crea o restablece una cuenta: `npm run panel:admin -w @gaceta/api -- <usuario> "Nombre"`. En Docker: `docker compose exec api npm run panel:admin -- <usuario> "Nombre"`. Pide la contraseña sin mostrarla.

## Bitácora

La pestaña **Bitácora** (solo Administración) muestra quién hizo cada cambio y cuándo: ediciones publicadas o borradas, notas y preguntas editadas, comentarios moderados, importaciones del directorio, altas y cambios de cuentas, entradas al panel e intentos fallidos de entrar. Se filtra por persona y por tipo.

No guarda contraseñas ni el texto de lo editado: solo qué campos cambiaron. Guarda el nombre de la cuenta en ese momento, así que la historia no cambia si después se renombra o desactiva.

## Comentarios

La pestaña **Comentarios** reúne lo que espera revisión: comentarios pendientes (con `MODERACION=previa` en la API) y los reportados por lectores. Desde ahí se aprueban, se mantienen publicados, se ocultan o se restauran.

## Personas

La pestaña **Personas** importa el directorio de la organización desde un CSV (encabezados `id`, `nombre` y, opcional, `región`; acepta coma, punto y coma o tabulador). El `id` debe coincidir con el `sub` del token de la app. La región del directorio se usa en el ranking de trivia cuando el token de la app no la trae. Con «Reemplazar el directorio completo» se borra a quien no venga en el archivo; sin esa opción solo se agregan o actualizan personas.

## Configuración

- En la API: `PANEL_CLAVE` (12 caracteres o más). Firma las sesiones y sirve para crear la primera cuenta de administración. Sin ella el panel responde que está desactivado.
- En `public/config.json` (o montado en Docker sin recompilar):

| Clave | Para qué |
| --- | --- |
| `orgName`, `pubName`, `primary`, `accent` | Nombre y colores, igual que en el visor |
| `apiUrl` | Dirección de la API si no está en el mismo dominio (vacío: mismo dominio) |
| `visorUrl` | Dirección del visor, para el botón «Ver en la gaceta» y abrir los PDF de ejemplo |

## Seguridad

- La sesión dura 8 horas y vive en `sessionStorage`: se cierra al cerrar la pestaña. Cambiar `PANEL_CLAVE` cierra todas las sesiones.
- Las contraseñas se guardan con scrypt y sal aleatoria; nunca en texto. Mínimo 10 caracteres.
- Tras 10 intentos fallidos desde una IP, la API bloquea el inicio de sesión 15 minutos.
- Publica el panel solo en la red interna o detrás de una VPN. El contenedor manda `noindex` y prohíbe mostrarlo dentro de otros sitios.
- Entrar con la cuenta de la organización (OIDC, por ejemplo Microsoft 365 o Google) queda pendiente.

## Desarrollo

```bash
PANEL_CLAVE=una-clave-larga-de-prueba npm run dev   # API, en la raíz
npm run dev:panel                                  # panel en http://localhost:5174
npm test -w @gaceta/panel
```
