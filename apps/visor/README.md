# Visor hojeable

Aplicación web que muestra la edición en PDF como revista: páginas que se voltean con el dedo, el mouse, los botones o las flechas del teclado.

- Render del PDF: [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0).
- Efecto de hoja: [StPageFlip](https://github.com/Nodlik/StPageFlip) (MIT).
- En celular muestra una página a la vez; en pantallas anchas, dos páginas como revista abierta.
- Carga primero la página visible y sus vecinas; el resto se carga en segundo plano.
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
{ "orgName": "Mi organización", "pubName": "Gaceta", "primary": "#24527A", "accent": "#E9A23B", "apiUrl": "" }
```

`apiUrl` vacío significa que la API está en la misma dirección que el visor (en Docker, nginx reenvía `/v1` a la API).

## Enlaces

- `/?edicion=<id>` abre una edición concreta; sin parámetro abre la más reciente.

## Pendiente

- Zoom con pellizco y doble toque.
- Notas, juegos y archivo (pantallas del prototipo).
- Modo sin conexión (PWA).
