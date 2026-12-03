// Genera public/ediciones/ejemplo.pdf: una edición ficticia de 12 páginas
// para probar el visor sin depender de contenido real.
import { writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const ANCHO = 612;
const ALTO = 792;
const primario = rgb(0.14, 0.32, 0.48);
const acento = rgb(0.91, 0.64, 0.23);
const gris = rgb(0.35, 0.38, 0.42);

const secciones = [
  ['Mensaje editorial', 'Bienvenida a esta edición de ejemplo. Aquí iría el mensaje del equipo editorial.'],
  ['Noticias', 'Resumen de los acontecimientos del mes en la organización.'],
  ['Nuestra gente', 'Historias de personas del equipo, aniversarios y reconocimientos.'],
  ['Aperturas', 'Nuevos espacios, oficinas o sucursales inauguradas en el periodo.'],
  ['Salud y bienestar', 'Consejos prácticos para cuidar la salud física y emocional.'],
  ['Capacitación', 'Cursos disponibles, fechas y cómo inscribirse.'],
  ['Deportes', 'Resultados de torneos internos y próximos encuentros.'],
  ['Cultura', 'Actividades culturales, recomendaciones y efemérides.'],
  ['Familia', 'Actividades para compartir con la familia.'],
  ['Pasatiempos', 'Sopa de letras, crucigrama y trivia del mes.'],
];

const parrafo =
  'Este texto es de relleno y solo sirve para mostrar cómo se ve una página con contenido. ' +
  'Cada organización publica aquí sus propias notas, fotografías y avisos. ';

function envolver(texto, fuente, tam, ancho) {
  const lineas = [];
  let linea = '';
  for (const palabra of texto.split(' ')) {
    const prueba = linea ? `${linea} ${palabra}` : palabra;
    if (fuente.widthOfTextAtSize(prueba, tam) > ancho && linea) {
      lineas.push(linea);
      linea = palabra;
    } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  return lineas;
}

const doc = await PDFDocument.create();
doc.setTitle('Gaceta · Edición de ejemplo');
doc.setProducer('Gaceta Digital');
const normal = await doc.embedFont(StandardFonts.Helvetica);
const negrita = await doc.embedFont(StandardFonts.HelveticaBold);

// Portada
let p = doc.addPage([ANCHO, ALTO]);
p.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: primario });
p.drawRectangle({ x: 0, y: 250, width: ANCHO, height: 8, color: acento });
p.drawText('GACETA', { x: 48, y: 640, size: 64, font: negrita, color: rgb(1, 1, 1) });
p.drawText('Edición de ejemplo', { x: 48, y: 600, size: 24, font: normal, color: acento });
p.drawText('Contenido ficticio para probar el visor hojeable', { x: 48, y: 210, size: 14, font: normal, color: rgb(1, 1, 1) });

// Interiores
secciones.forEach(([titulo, resumen], i) => {
  p = doc.addPage([ANCHO, ALTO]);
  p.drawRectangle({ x: 0, y: ALTO - 70, width: ANCHO, height: 70, color: primario });
  p.drawText(titulo, { x: 48, y: ALTO - 46, size: 22, font: negrita, color: rgb(1, 1, 1) });
  p.drawRectangle({ x: 48, y: 430, width: ANCHO - 96, height: 230, color: rgb(0.9, 0.92, 0.95) });
  p.drawText('Espacio para fotografía', { x: 230, y: 540, size: 13, font: normal, color: gris });
  let y = 400;
  for (const linea of envolver(resumen, negrita, 14, ANCHO - 96)) {
    p.drawText(linea, { x: 48, y, size: 14, font: negrita, color: primario });
    y -= 22;
  }
  y -= 8;
  for (const linea of envolver(parrafo.repeat(4), normal, 11, ANCHO - 96)) {
    if (y < 70) break;
    p.drawText(linea, { x: 48, y, size: 11, font: normal, color: gris });
    y -= 17;
  }
  p.drawText(String(i + 2), { x: ANCHO / 2 - 4, y: 30, size: 10, font: normal, color: gris });
});

// Contraportada
p = doc.addPage([ANCHO, ALTO]);
p.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: acento });
p.drawText('Gracias por leer', { x: 48, y: 400, size: 32, font: negrita, color: primario });
p.drawText('Hecho con Gaceta Digital · software libre', { x: 48, y: 360, size: 13, font: normal, color: primario });

await mkdir(new URL('../public/ediciones/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/ediciones/ejemplo.pdf', import.meta.url), await doc.save());
console.log(`Listo: ${doc.getPageCount()} páginas`);
