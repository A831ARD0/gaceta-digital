// Convierte una entrada de la bitácora en una frase: "Ana López publicó la edición «Marzo»".

const ROL = { admin: 'Administración', editor: 'Edición', moderador: 'Moderación' };
const CAMPO = {
  numero: 'número',
  titulo: 'título',
  publicadaEn: 'fecha',
  pagina: 'página',
  seccion: 'sección',
  region: 'región',
  resumen: 'resumen',
  cuerpo: 'texto',
  pregunta: 'pregunta',
  opciones: 'opciones',
  correcta: 'respuesta correcta',
};

const comillas = (t) => (t ? `«${t}»` : '(sin título)');
const listaY = (partes) => (partes.length < 2 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`);
const camposDe = (d) => (d?.campos?.length ? ` (${listaY(d.campos.map((c) => CAMPO[c] ?? c))})` : '');

// De quién y en qué nota; el texto del comentario no se guarda.
const deComentario = (b) => {
  const autor = b.detalle?.autorNombre ?? b.detalle?.autor;
  return `${autor ? ` de ${autor}` : ''}${b.titulo ? ` en la nota ${comillas(b.titulo)}` : ''}`;
};

const FRASES = {
  'sesion.entrar': () => 'entró al panel',
  'sesion.fallo': (b) => `intentó entrar como ${comillas(b.titulo)} con una contraseña incorrecta`,
  'cuenta.contrasena': () => 'cambió su contraseña',
  'usuario.crear': (b) => `creó la cuenta de ${b.titulo} con el rol ${ROL[b.detalle?.rol] ?? b.detalle?.rol}`,
  'usuario.editar': (b) => {
    const d = b.detalle ?? {};
    const partes = [];
    if (d.rol) partes.push(`le cambió el rol a ${ROL[d.rol] ?? d.rol}`);
    if (d.activo === false) partes.push('la desactivó');
    if (d.activo === true) partes.push('la activó');
    if (d.nombre) partes.push('le cambió el nombre');
    if (d.contrasena) partes.push('le restableció la contraseña');
    return `editó la cuenta de ${b.titulo}${partes.length ? `: ${listaY(partes)}` : ''}`;
  },
  'edicion.crear': (b) => `creó la edición ${comillas(b.titulo)}`,
  'edicion.editar': (b) => `editó los datos de la edición ${comillas(b.titulo)}${camposDe(b.detalle)}`,
  'edicion.publicar': (b) => `publicó la edición ${comillas(b.titulo)}`,
  'edicion.despublicar': (b) => `pasó a borrador la edición ${comillas(b.titulo)}`,
  'edicion.borrar': (b) => `borró la edición ${comillas(b.titulo)}`,
  'edicion.pdf': (b) => `subió el PDF de la edición ${comillas(b.titulo)}`,
  'edicion.orden': (b) => {
    const que = listaY([b.detalle?.notas ? 'las notas' : null, b.detalle?.trivias ? 'las preguntas' : null].filter(Boolean)) || 'el contenido';
    return `cambió el orden de ${que} de la edición ${comillas(b.titulo)}`;
  },
  'nota.crear': (b) => `agregó la nota ${comillas(b.titulo)}`,
  'nota.editar': (b) => `editó la nota ${comillas(b.titulo)}${camposDe(b.detalle)}`,
  'nota.borrar': (b) => `borró la nota ${comillas(b.titulo)}`,
  'trivia.crear': (b) => `agregó la pregunta ${comillas(b.titulo)}`,
  'trivia.editar': (b) => `editó la pregunta ${comillas(b.titulo)}${camposDe(b.detalle)}`,
  'trivia.borrar': (b) => `borró la pregunta ${comillas(b.titulo)}`,
  'sopa.guardar': (b) => `guardó la sopa de letras de la edición ${comillas(b.titulo)}`,
  'sopa.quitar': (b) => `quitó la sopa de letras de la edición ${comillas(b.titulo)}`,
  'comentario.ocultar': (b) => `ocultó un comentario${deComentario(b)}`,
  'comentario.publicar': (b) => `publicó un comentario${deComentario(b)}`,
  'personas.importar': (b) => {
    const d = b.detalle ?? {};
    const borradas = d.borradas ? `, borró ${d.borradas}` : '';
    return `importó el directorio de personas (${d.guardadas ?? 0} guardadas${borradas}; ${d.total ?? 0} en total${d.reemplazar ? ', reemplazo completo' : ''})`;
  },
};

export function fraseBitacora(b) {
  const quien = b.cuentaNombre ?? (b.accion === 'sesion.fallo' ? 'Alguien' : 'Cuenta desconocida');
  const que = FRASES[b.accion]?.(b) ?? `${b.accion} ${b.titulo ? comillas(b.titulo) : ''}`.trim();
  return { quien, que };
}

// Enlace al objeto dentro del panel, si todavía puede existir.
export function enlaceBitacora(b) {
  if (b.accion.endsWith('.borrar') && b.tipo === 'edicion') return null;
  if (['edicion', 'sopa'].includes(b.tipo) && b.objetoId) return `#/edicion/${encodeURIComponent(b.objetoId)}`;
  if (['nota', 'trivia'].includes(b.tipo) && b.detalle?.edicionId) return `#/edicion/${encodeURIComponent(b.detalle.edicionId)}`;
  if (b.tipo === 'comentario') return '#/comentarios';
  return null;
}

// Cuánto tiempo se conserva la bitácora, en palabras. 0 o nada: para siempre (sin texto).
export function plazoBitacora(dias) {
  if (!Number.isInteger(dias) || dias <= 0) return null;
  if (dias % 365 === 0) return dias === 365 ? 'un año' : `${dias / 365} años`;
  if (dias % 30 === 0 && dias < 365) return dias === 30 ? 'un mes' : `${dias / 30} meses`;
  return dias === 1 ? '1 día' : `${dias} días`;
}
