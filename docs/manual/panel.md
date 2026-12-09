# Manual del panel editorial

El panel es donde el equipo editorial publica cada edición de la gaceta y cuida la conversación de los lectores. Se abre en el navegador, en la dirección interna que te dé quien lo instaló.

## Entrar

Escribe tu **usuario** y **contraseña**. La sesión dura 8 horas y se cierra al cerrar la pestaña. Tras 10 intentos fallidos desde el mismo equipo, el panel bloquea la entrada 15 minutos.

Para cambiar tu contraseña, pulsa tu nombre arriba a la derecha (**Mi cuenta**). Debe tener al menos 10 caracteres.

## Qué ve cada rol

| Rol | Secciones |
| --- | --- |
| Administración | Ediciones, Comentarios, Personas, Usuarios y Bitácora |
| Edición | Ediciones |
| Moderación | Comentarios |

## Publicar una edición

Cada edición es una revista en PDF con sus notas y juegos. Mientras es **borrador**, nadie fuera del panel la ve.

1. **Ediciones → Nueva edición.** Escribe el número, el título (por ejemplo «Edición de enero») y la fecha de publicación. Pulsa **Crear borrador**.
2. **PDF de la revista → Subir PDF.** Elige la revista exportada a PDF. Para cambiarlo después, usa **Reemplazar PDF**; los lectores verán el nuevo de inmediato.
3. **Notas → Agregar nota.** Cada nota es un artículo que se lee completo en el celular:
   - **Título**, **Sección** (por ejemplo «Deportes») y **Región** a la que va dirigida.
   - **Página**: la página del PDF donde aparece; el lector puede saltar a ella con «Ver en la revista».
   - **Resumen**: una o dos líneas que se ven en la lista.
   - **Texto**: separa los párrafos con una línea en blanco.
4. **Trivia → Agregar pregunta.** Escribe la pregunta, al menos dos opciones y marca cuál es la correcta. Los lectores con sesión suman puntos para su región.
5. **Sopa de letras** (opcional). Escribe las palabras separadas por comas, por ejemplo `GACETA, EQUIPO, FAMILIA`, y pulsa **Guardar sopa**.
6. **Orden.** Las flechas **↑** y **↓** de cada nota y pregunta cambian el orden en que aparecen las notas y las preguntas. Las nuevas se agregan al final.
7. **Publicar.** El botón se activa cuando la edición ya tiene PDF. Desde ese momento aparece en la gaceta como la edición más reciente. **Ver en la gaceta** la abre como la ve un lector.

Puedes editar notas, preguntas y la sopa también con la edición publicada; los cambios se ven al momento.

Para retirar una edición, pulsa **Pasar a borrador**. Solo los borradores se pueden borrar (**Borrar edición**); al borrarla se borra también su PDF.

> Borrar una pregunta de trivia borra los puntos que ya ganaron los lectores con ella.

## Moderar comentarios

La sección **Comentarios** muestra lo que espera revisión; el número junto al nombre de la sección es lo pendiente.

- **Por revisar:** comentarios reportados por los lectores y, si la instalación usa moderación previa, los que esperan aprobación.
- **Ocultos** y **Publicados:** el historial.

Qué hacer con cada uno:

| Botón | Efecto |
| --- | --- |
| **Aprobar** | Publica un comentario que esperaba revisión. |
| **Mantener publicado** | Deja visible un comentario reportado y descarta sus reportes. |
| **Ocultar** / **Dejar oculto** | Nadie lo ve, ni su autor. |
| **Restaurar** | Vuelve a publicar un comentario oculto. |

Cada lector puede reportar una vez un comentario ajeno. Cuando lo reportan 3 lectores distintos (o el número que se configuró), se oculta solo hasta que alguien lo revise.

## Directorio de personas

Solo Administración. La sección **Personas** carga la lista de la organización para mostrar nombres correctos en los comentarios y asignar la región de cada quien en la trivia.

1. Prepara un archivo CSV con los encabezados `id`, `nombre` y, opcional, `región`. Acepta coma, punto y coma o tabulador.
   ```
   id,nombre,región
   1001,Ana López,Norte
   1002,Beto Ruiz,Sur
   ```
2. **Importar directorio**, elige el archivo y pulsa **Importar**.

El `id` debe ser el mismo con el que la app de la organización identifica a cada persona. Sin marcar «Reemplazar el directorio completo» solo se agregan o actualizan personas; marcándola, se borra a quien no venga en el archivo.

## Cuentas del equipo

Solo Administración. En **Usuarios**:

- **Crear una cuenta:** usuario, nombre y rol. El panel propone una contraseña al azar y la muestra **una sola vez**: cópiala y compártela por un medio seguro. La persona la cambia después en Mi cuenta.
- **Cambiar el rol** o **desactivar** una cuenta: aplica en la siguiente acción de esa persona.
- **Nueva contraseña:** genera otra y cierra las sesiones abiertas de esa persona.

Siempre debe quedar al menos una cuenta de Administración activa.

## Bitácora

Solo Administración. Muestra quién hizo cada cambio y cuándo: ediciones publicadas o borradas, notas y preguntas editadas, comentarios moderados, importaciones del directorio, cuentas creadas o cambiadas, entradas al panel e intentos fallidos. Se puede filtrar por persona y por tipo.

No guarda contraseñas, ni el texto de lo editado, ni lo que escriben los lectores: solo qué cambió. Se conserva un año (o lo que se haya configurado) y lo más antiguo se borra solo.

## Métricas

En **Ediciones**, arriba de la lista, aparece el total de visitas registradas y cuántas fueron de lectores identificados por la app de la organización.
