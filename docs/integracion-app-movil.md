# Integración con una app móvil

La gaceta es pública. Cuando se abre desde la app móvil de la organización, donde el usuario ya inició sesión, la app puede identificarlo para registrar quién lee y cuándo.

## Flujo

1. El servidor de la app genera un token JWT **HS256** con la clave compartida `APP_TOKEN_SECRET`:
   ```json
   { "sub": "id-del-usuario", "nombre": "Ana López", "region": "Norte", "iat": 1764720000, "exp": 1764720300 }
   ```
   Vida máxima: 10 minutos. `nombre` y `region` son opcionales. El nombre aparece en los comentarios de la persona; si la organización carga su directorio en el panel (sección **Personas**), el nombre del directorio tiene prioridad. El `sub` debe ser el mismo id que se usa en ese directorio. Si el token no trae `region`, se usa la del directorio para el ranking de trivia y las métricas.
2. La app abre el visor en una vista web con el token en el fragmento de la dirección:
   ```
   https://gaceta.ejemplo.org/#token=<token>
   ```
   También puede abrir una pantalla concreta: `/revista?edicion=ed-001&pagina=8`, `/nota/<id>`, `/juegos` o `/archivo`, siempre con `#token=<token>` al final.
   El fragmento (`#...`) no viaja al servidor ni queda en bitácoras. El visor lo lee, lo borra de la dirección y lo envía en `Authorization: Bearer <token>` en cada llamada a la API.
   Como el token dura poco, la app puede renovarlo sin recargar la página:
   ```js
   webview.postMessage({ type: 'gaceta:token', token: nuevoToken })
   ```
3. La API valida firma y vigencia. Si es válido, los eventos quedan asociados al usuario, y el lector puede ver y escribir comentarios, reaccionar y sumar puntos de trivia para su `region`.
4. Si el token falta o no es válido, la lectura sigue funcionando como visita anónima.
5. Los eventos identificados se envían por webhook o se consultan por API desde los sistemas de la organización.

> La clave se genera en el servidor, nunca dentro de la app. No se debe firmar el token en el celular.
