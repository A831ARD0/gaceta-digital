# Gaceta Digital

Plataforma **open source** para publicar la revista o gaceta interna de cualquier organización: un visor hojeable propio, notas, juegos, archivo de ediciones y métricas de lectura, sin depender de servicios de pago por suscripción.

> Estado: **en desarrollo**. Ya funcionan el visor (revista hojeable, notas, juegos y archivo), el panel editorial para publicar ediciones y la API sobre PostgreSQL; ver el [plan de trabajo](docs/arquitectura.md#plan-de-trabajo).

## Qué resuelve

- **Lectura pública, sin cuenta.** Cualquier persona con el enlace puede leer y hojear la edición.
- **Métricas públicas anónimas.** Cuántas visitas tuvo cada edición y nota, y desde qué ciudad aproximada (no se guarda la IP completa).
- **Lectores identificados.** Dentro de la app móvil de la organización el usuario ya tiene sesión: la app abre la gaceta con un código firmado y la gaceta sabe **quién** lee **qué** y **cuándo**.
- **Participación con sesión.** Reacciones y comentarios requieren iniciar sesión. Sin sesión solo se ve cuántos comentarios hay.
- **Integración sin dependencia.** Funciona sola, y se conecta con otros sistemas (ERP, intranet, BI, identidad) por API REST, webhooks y OIDC.

## Estructura

```
apps/
  api/      API REST (Node.js + Fastify): ediciones, eventos de lectura, token de la app móvil
  visor/    Visor hojeable web/PWA (PDF.js + StPageFlip)
  panel/    Panel editorial: ediciones, PDF, notas y juegos
docs/
  arquitectura.md            Componentes, decisiones y plan
  integracion-app-movil.md   Cómo abrir la gaceta con sesión desde una app
  api/openapi.yaml           Contrato de la API
  decisiones/                Registro de decisiones (ADR)
```

## Empezar

Requisitos: Node.js 22 o superior; Docker opcional.

```bash
npm install
npm test
npm run dev          # API en http://localhost:3000
npm run dev:visor    # visor en http://localhost:5173 (en otra terminal)
npm run dev:panel    # panel en http://localhost:5174 (en otra terminal)
```

El panel necesita `PANEL_CLAVE` en la API (mínimo 12 caracteres), por ejemplo `PANEL_CLAVE=una-clave-larga npm run dev`. La primera vez se entra con esa clave y el usuario vacío para crear la cuenta de administración; después cada persona entra con su usuario (ver [apps/panel](apps/panel/README.md#usuarios-y-roles)).

Sin `DATABASE_URL`, `npm run dev` guarda todo en memoria con contenido de ejemplo. Para usar PostgreSQL, define `DATABASE_URL` (ver [apps/api](apps/api/README.md#almacenamiento)).

Con Docker (visor + panel + API + PostgreSQL), el visor queda en http://localhost:8080 y el panel en http://localhost:8081. Define `PANEL_CLAVE` en `.env` antes de arrancar:

```bash
cp .env.example .env
docker compose up --build
```

Los datos quedan en el volumen `datos` y los PDF subidos en `archivos`; ambos sobreviven a reinicios. Antes de instalarlo de verdad, cambia las claves de `.env`, pon `DATOS_EJEMPLO=false` y deja el panel (puerto 8081) solo en la red interna o detrás de una VPN.

Prueba rápida:

```bash
curl http://localhost:3000/health
```

## Configuración

Todo se configura por variables de entorno (ver [`.env.example`](.env.example)). El nombre de la organización, el de la publicación y los colores son configurables: el producto no trae ninguna marca fija.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md). Los cambios entran por pull request a `main`.

## Licencia

[MIT](LICENSE).
