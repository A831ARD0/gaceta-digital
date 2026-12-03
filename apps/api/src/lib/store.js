// Almacén en memoria para el esqueleto. Se reemplazará por PostgreSQL
// manteniendo esta misma interfaz.
export function createMemoryStore() {
  const ediciones = [
    {
      id: 'ed-001',
      titulo: 'Edición de ejemplo',
      publicadaEn: '2026-12-01',
      pdfUrl: '/ediciones/ejemplo.pdf',
      notas: [
        { id: 'nota-1', titulo: 'Nota de ejemplo', comentarios: [{ autor: 'usuario-1', texto: 'Comentario de ejemplo' }] },
      ],
    },
  ];
  const eventos = [];

  return {
    listEdiciones: () => ediciones.map(({ notas, ...e }) => ({ ...e, notas: notas.length })),
    getNota: (id) => ediciones.flatMap((e) => e.notas).find((n) => n.id === id) ?? null,
    addEvento: (evento) => {
      eventos.push(evento);
      return evento;
    },
    resumenVisitas: () => {
      const porCiudad = {};
      let identificadas = 0;
      for (const e of eventos) {
        if (e.tipo !== 'vista') continue;
        if (e.usuario) identificadas++;
        const ciudad = e.ciudad ?? 'Desconocida';
        porCiudad[ciudad] = (porCiudad[ciudad] ?? 0) + 1;
      }
      const total = Object.values(porCiudad).reduce((a, b) => a + b, 0);
      return { total, identificadas, porCiudad };
    },
  };
}
