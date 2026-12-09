# Manual de instalación

Esta guía instala Gaceta Digital en un servidor propio con Docker: el visor para los lectores, el panel editorial, la API y la base de datos PostgreSQL.

## 1. Qué necesitas

- Un servidor Linux con **Docker** y **Docker Compose** (2 GB de RAM y 10 GB de disco alcanzan para empezar; los PDF ocupan la mayor parte).
- Un **dominio** para el visor, por ejemplo `gaceta.tuorganizacion.org`, con **HTTPS**. Sin HTTPS los navegadores no activan la lectura sin conexión.
- Una forma de llegar al **panel** solo desde la red interna o una VPN. El panel no debe quedar abierto a internet.
- `git` y `openssl` para descargar el código y generar las claves.

## 2. Descargar el código

```bash
git clone https://github.com/<organizacion>/gaceta-digital.git
cd gaceta-digital
```

## 3. Configurar

Copia el archivo de ejemplo:

```bash
cp .env.example .env
```

Edita `.env` y cambia, como mínimo:

| Variable | Qué poner |
| --- | --- |
| `POSTGRES_PASSWORD` | Una clave para la base de datos, sin `@ : / #`. Genera una con `openssl rand -hex 24`. |
| `PANEL_CLAVE` | La clave del servidor para el panel (12 caracteres o más). Genera una con `openssl rand -base64 24`. Guárdala en un lugar seguro: sirve para crear la primera cuenta de administración. |
| `APP_TOKEN_SECRET` | La clave que compartes con la app de la organización para identificar lectores. Genera una con `openssl rand -hex 32`. Si todavía no hay app, puedes dejarla vacía: la gaceta funciona como lectura pública. |
| `DATOS_EJEMPLO` | `false` en una instalación real (con `true` se carga una edición ficticia para probar). |

Opcionales:

| Variable | Por defecto | Para qué |
| --- | --- | --- |
| `MODERACION` | `posterior` | `posterior`: los comentarios se publican al enviarse. `previa`: esperan aprobación en el panel. |
| `REPORTES_PARA_OCULTAR` | `3` | Reportes de lectores distintos que ocultan un comentario hasta revisarlo. `0`: nunca automático. |
| `BITACORA_DIAS` | `365` | Días que se conserva la bitácora del panel. `0`: no se borra nunca. |
| `MAX_PDF_MB` | `100` | Tamaño máximo del PDF de cada edición. |

> No subas `.env` a ningún repositorio: tiene las claves de tu instalación.

## 4. Nombre y colores

El nombre de la organización, el de la publicación y los colores se leen de un archivo `config.json`, sin recompilar. Crea uno para el visor y otro para el panel junto a `docker-compose.yml`:

`config.json` (visor):

```json
{
  "orgName": "Nombre de tu organización",
  "pubName": "Gaceta",
  "primary": "#24527A",
  "accent": "#E9A23B",
  "apiUrl": "",
  "loginUrl": ""
}
```

`config.panel.json` (panel):

```json
{
  "orgName": "Nombre de tu organización",
  "pubName": "Gaceta",
  "primary": "#24527A",
  "accent": "#E9A23B",
  "apiUrl": "",
  "visorUrl": "https://gaceta.tuorganizacion.org"
}
```

Después quita el `#` de las líneas `volumes` de los servicios `visor` y `panel` en `docker-compose.yml` para montarlos:

```yaml
  visor:
    volumes:
      - ./config.json:/usr/share/nginx/html/config.json:ro
  panel:
    volumes:
      - ./config.panel.json:/usr/share/nginx/html/config.json:ro
```

`apiUrl` vacío significa que la API está en el mismo dominio (el contenedor ya reenvía `/v1` a la API). Solo cámbialo si publicas la API en otra dirección.

## 5. Arrancar

```bash
docker compose up -d --build
```

La primera vez tarda unos minutos en compilar. Al arrancar, la API crea las tablas sola. Comprueba que responde:

```bash
curl http://localhost:3000/health
```

Debe contestar `{"ok":true}`. Los servicios quedan en:

| Servicio | Puerto | Quién entra |
| --- | --- | --- |
| Visor | 8080 | Lectores (público, por tu dominio con HTTPS) |
| Panel | 8081 | Equipo editorial (solo red interna o VPN) |
| API | 3000 | La usan el visor y el panel; no hace falta publicarla aparte |
| PostgreSQL | sin publicar | Solo la API |

## 6. Publicar con HTTPS

Pon un proxy inverso con certificado delante del visor (Caddy, nginx, Traefik o el que ya uses). Ejemplo con Caddy, que obtiene el certificado solo:

```
gaceta.tuorganizacion.org {
  reverse_proxy localhost:8080
}
```

Para el panel, usa una dirección que solo se resuelva o se alcance dentro de la red interna o la VPN, por ejemplo `panel-gaceta.interno` → `localhost:8081`.

Si tu proxy sabe la ciudad del visitante (por geolocalización), puede mandarla a la API en el encabezado `X-Ciudad` para las métricas. La API nunca guarda la IP.

## 7. Crear la primera cuenta de administración

1. Abre el panel.
2. Deja **Usuario** vacío y escribe la `PANEL_CLAVE` en **Contraseña**.
3. Ve a **Usuarios** y crea tu cuenta con rol **Administración**. El panel muestra una contraseña al azar una sola vez: cópiala.
4. Cierra sesión y entra con tu usuario. Desde ese momento la `PANEL_CLAVE` ya no sirve para entrar.

Continúa con el [manual del panel](panel.md) para publicar la primera edición.

## 8. Respaldos

Todo lo importante vive en dos volúmenes de Docker:

| Volumen | Qué guarda |
| --- | --- |
| `datos` | La base de datos: ediciones, notas, comentarios, cuentas, métricas y bitácora |
| `archivos` | Los PDF de las ediciones |

Respaldo de la base de datos:

```bash
docker compose exec -T db pg_dump -U gaceta gaceta > respaldo-$(date +%F).sql
```

Respaldo de los PDF:

```bash
docker run --rm -v gaceta-digital_archivos:/datos -v "$PWD":/respaldo alpine tar czf /respaldo/archivos-$(date +%F).tar.gz -C /datos .
```

El nombre del volumen lleva delante el de la carpeta del proyecto; revísalo con `docker volume ls`. Programa ambos respaldos a diario y guárdalos fuera del servidor.

Para restaurar la base en una instalación nueva:

```bash
docker compose exec -T db psql -U gaceta gaceta < respaldo-AAAA-MM-DD.sql
```

## 9. Actualizar

```bash
git pull
docker compose up -d --build
```

Las migraciones nuevas de la base se aplican solas al arrancar la API. Haz un respaldo antes de actualizar.

## 10. Si algo falla

| Síntoma | Qué revisar |
| --- | --- |
| El panel dice que está desactivado | `PANEL_CLAVE` vacía, de ejemplo o con menos de 12 caracteres. Corrígela en `.env` y reinicia con `docker compose up -d`. |
| Nadie de administración puede entrar | Desde el servidor: `docker compose exec api npm run panel:admin -- <usuario> "Nombre"`. Pide la contraseña nueva sin mostrarla. |
| «No se pudo conectar con el servidor de la gaceta» | La API no está arriba: `docker compose ps` y `docker compose logs api`. |
| No se puede subir un PDF grande | Sube `MAX_PDF_MB` (el panel acepta hasta 110 MB). |
| La lectura sin conexión no funciona | El visor debe abrirse por HTTPS. En iOS dentro de una app, ver [integración con la app](../integracion-app-movil.md#lectura-sin-conexión-dentro-de-la-app). |
| La base no arranca | `POSTGRES_PASSWORD` vacía o con caracteres especiales. |

Registros de cada servicio: `docker compose logs -f api` (o `visor`, `panel`, `db`).
