// Contenido ficticio para probar la plataforma sin datos reales.
// Las páginas coinciden con el PDF de ejemplo del visor (apps/visor/scripts/generar-ejemplo.js).
const relleno =
  'Este texto es de relleno. Cada organización publica aquí sus propias notas, fotografías y avisos desde el panel editorial.';

const nota = (id, edicionId, pagina, seccion, titulo, region, resumen) => ({
  id,
  edicionId,
  pagina,
  seccion,
  titulo,
  region,
  resumen,
  cuerpo: [resumen, relleno],
});

export function ejemplo() {
  return {
    ediciones: [
      {
        id: 'ed-001',
        numero: 2,
        titulo: 'Edición de ejemplo',
        publicadaEn: '2026-12-01',
        pdfUrl: '/ediciones/ejemplo.pdf',
      },
      {
        id: 'ed-000',
        numero: 1,
        titulo: 'Edición anterior de ejemplo',
        publicadaEn: '2026-11-01',
        pdfUrl: '/ediciones/ejemplo.pdf',
      },
    ],
    notas: [
      {
        ...nota('mensaje-editorial', 'ed-001', 2, 'Editorial', 'Mensaje editorial', 'Toda la organización',
          'Bienvenida a esta edición de ejemplo y lo que encontrarás en ella.'),
        comentarios: [{ id: '00000000-0000-4000-8000-000000000001', autor: 'usuario-1', texto: 'Comentario de ejemplo', fecha: '2026-12-01T15:00:00.000Z' }],
      },
      nota('aperturas', 'ed-001', 5, 'Aperturas', 'Nuevos espacios del periodo', 'Toda la organización',
        'Las oficinas y sucursales que abrieron sus puertas este mes.'),
      nota('salud', 'ed-001', 6, 'Salud y bienestar', 'Consejos para cuidarte', 'Toda la organización',
        'Recomendaciones prácticas para la salud física y emocional.'),
      nota('torneo', 'ed-001', 8, 'Deportes', 'Torneo deportivo anual', 'Todas las regiones',
        'Resultados del torneo interno y fechas de los próximos encuentros.'),
      nota('familia', 'ed-001', 10, 'Familia', 'Actividades para compartir', 'Región Norte',
        'Propuestas para disfrutar en familia durante las vacaciones.'),
      nota('capacitacion-anterior', 'ed-000', 7, 'Capacitación', 'Cursos del trimestre', 'Toda la organización',
        'Cursos disponibles, fechas y cómo inscribirse.'),
      nota('cultura-anterior', 'ed-000', 9, 'Cultura', 'Agenda cultural', 'Región Sur',
        'Actividades culturales y recomendaciones del mes.'),
    ],
    trivias: [
      {
        id: 'trivia-1',
        edicionId: 'ed-001',
        pregunta: '¿En qué sección de esta edición se habla del torneo deportivo?',
        opciones: ['Noticias', 'Deportes', 'Salud y bienestar'],
        correcta: 1,
      },
      {
        id: 'trivia-2',
        edicionId: 'ed-001',
        pregunta: '¿En qué página está la sección Familia?',
        opciones: ['Página 4', 'Página 7', 'Página 10'],
        correcta: 2,
      },
    ],
    sopas: [
      {
        id: 'sopa-1',
        edicionId: 'ed-001',
        titulo: 'Sopa de letras',
        palabras: ['GACETA', 'TORNEO', 'FAMILIA', 'SALUD', 'CULTURA', 'EQUIPO'],
      },
    ],
  };
}
