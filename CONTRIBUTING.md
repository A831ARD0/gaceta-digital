# Cómo contribuir

Gracias por tu interés en Gaceta Digital.

1. Abre un *issue* para describir el error o la propuesta antes de trabajar en algo grande.
2. Crea una rama desde `main` (`feat/...`, `fix/...`, `docs/...`).
3. Corre `npm test` antes de abrir el pull request.
4. Describe en el pull request qué cambia y cómo probarlo.

## Reglas

- El producto es genérico: no agregues nombres, logotipos ni datos de una organización concreta. Todo lo particular va en configuración.
- No subas datos personales reales ni credenciales. Usa datos de ejemplo.
- Los cambios a la API se reflejan en `docs/api/openapi.yaml`.
- Las decisiones de arquitectura se registran en `docs/decisiones/`.
- Al contribuir aceptas que tu aporte se publique bajo la licencia del proyecto, [AGPL-3.0 o posterior](LICENSE).

## Mensajes de commit

Formato sugerido: `tipo: descripción breve` (`feat`, `fix`, `docs`, `test`, `chore`).
