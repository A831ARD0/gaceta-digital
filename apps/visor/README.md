# Visor

Aplicación web del lector, con cuatro pestañas:

| Pestaña | Qué hace |
| --- | --- |
| **Inicio** | Edición más reciente y sus notas. Cada nota se lee completa en el celular, sin zoom, y enlaza a su página en la revista. |
| **Revista** | La edición en PDF como revista hojeable (detalles abajo). |
| **Juegos** | Trivia de la edición, sopa de letras y ranking de puntos por región. |
| **Archivo** | Ediciones anteriores y búsqueda en todas las notas (sin importar acentos ni mayúsculas). |

Sin sesión se lee todo y se juega; de los comentarios solo se ve cuántos hay. Con sesión (token de la app móvil o inicio de sesión web) se ven y escriben comentarios, se reacciona y la trivia suma puntos a la región del lector. Los comentarios se muestran como texto, nunca como HTML.

## Revista hojeable

Páginas que se voltean con el dedo, el mouse, los botones o las flechas del teclado. PDF.js y StPageFlip se descargan solo al abrir esta pestaña.

- Render del PDF: [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0).
- Efecto de hoja: [StPageFlip](https://github.com/Nodlik/StPageFlip) (MIT).
- En celular muestra una página a la vez; en pantallas anchas, dos páginas como revista abierta.
- Carga primero la página visible y sus vecinas; el resto se carga en segundo plano.
- **Zoom** para leer texto chico: pellizco con dos dedos, doble toque (o doble clic), botón de lupa, Ctrl + rueda o pellizco del trackpad, y teclas `+` / `-` / `Esc`. Con zoom se arrastra para mover la vista y las páginas visibles se vuelven a dibujar con más resolución; al cambiar de página se regresa a la vista completa.
- No pide cuenta. Si se abre desde la app móvil con un token, las lecturas quedan identificadas (ver [docs/integracion-app-movil.md](../../docs/integracion-app-movil.md)).

## Desarrollo

Desde la raíz del repositorio, en dos terminales:

```bash
npm run dev          # API en http://localhost:3000
```

```bash
npm run dev:visor    # visor en http://localhost:5173
```

Para regenerar la edición ficticia de ejemplo (`public/ediciones/ejemplo.pdf`):

```bash
npm run ejemplo -w @gaceta/visor
```

## Configuración

`public/config.json` se lee al abrir el visor, así que nombre y colores se cambian sin recompilar:

```json
{ "orgName": "Mi organización", "pubName": "Gaceta", "primary": "#24527A", "accent": "#E9A23B", "apiUrl": "", "loginUrl": "" }
```

- `apiUrl` vacío significa que la API está en la misma dirección que el visor (en Docker, nginx reenvía `/v1` a la API).
- `loginUrl` es el inicio de sesión web de la organización (OIDC/SAML). El visor lo abre con `?volver=<ruta>` y espera regresar a esa ruta con `#token=<jwt>`. Vacío: el visor invita a abrir la gaceta desde la app de la organización.

## Enlaces

El visor usa rutas reales (el fragmento `#` queda reservado para el token):

- `/` inicio · `/nota/<id>` una nota · `/juegos` · `/archivo`
- `/revista?edicion=<id>&pagina=<n>` abre una edición en una página; sin parámetros abre la más reciente.

El servidor debe responder `index.html` en cualquier ruta (el `nginx.conf` incluido ya lo hace).

## Comentarios

Con sesión, el lector ve los comentarios publicados y los suyos que esperan revisión (marcados «En revisión»). Cada comentario muestra el nombre de su autor (del directorio de personas o del token). Puede reportar los comentarios de otros; el equipo editorial los revisa en el panel.

## Lectura sin conexión

En la versión compilada (`npm run build`), un service worker (`/sw.js`) permite leer sin internet:

- **La app** se guarda completa al abrirla por primera vez: abre sin conexión en cualquier ruta (`/`, `/nota/<id>`, `/revista`…).
- **Al abrir una edición en la revista** se guarda entera: su PDF, sus notas y sus juegos. Abajo de la revista aparece «✓ Disponible sin conexión», y en **Archivo** se marca. Se conservan las **3 ediciones** abiertas más recientemente; al abrir una cuarta se borra el PDF de la más antigua.
- Con el **ahorro de datos** del celular activado no se descarga nada solo: aparece el botón «Guardar para leer sin conexión».
- Lo demás que se lee (lista de ediciones, notas, juegos, ranking) se guarda al verlo, siempre con la versión más reciente cuando hay red; con red lenta, a los 4 segundos se muestra lo guardado.
- **Nada personal se guarda**: no se guardan comentarios, búsquedas, `/v1/yo` ni respuestas pedidas con sesión (pueden traer reacciones propias). Comentar, reaccionar y jugar con puntos necesitan conexión.
- Sin red aparece arriba «Sin conexión · Estás viendo lo guardado en este dispositivo».
- Las versiones nuevas se activan solas; la anterior se conserva un tiempo para no romper una pestaña abierta.

Para probarlo en local: `npm run build -w @gaceta/visor` y `npm run preview -w @gaceta/visor` (http://localhost:4173, con la API en el puerto 3000). En `npm run dev:visor` no hay service worker.

Código: `src/sin-conexion/` (`reglas.js` tiene las reglas con pruebas; `sw.js` el service worker; `cliente.js` el lado de la página). `vite.config.js` arma `/sw.js` con la lista de archivos de cada versión.

## Gestos

StPageFlip se configura con `useMouseEvents: false` y `src/gestos.js` maneja los punteros: con un dedo reenvía el arrastre a StPageFlip (mantiene el efecto de hoja), con dos dedos hace zoom, y con zoom un dedo mueve la vista. La matemática del zoom está en `src/zoom.js` y tiene pruebas.

## Pendiente

- La sesión vive en memoria: al recargar la página se pierde hasta que la app mande otro token.
