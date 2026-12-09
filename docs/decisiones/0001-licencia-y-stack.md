# 0001. Licencia y tecnologías base

- **Estado:** aceptada
- **Fecha:** 2026-12-02

## Contexto

El proyecto es open source, sin cobro, y debe poder instalarse en cualquier servidor sin depender de servicios de terceros de pago.

## Decisión

- Licencia **MIT** (reemplazada por AGPL-3.0, ver [0002](0002-licencia-agpl.md)).
- API en **Node.js 22 + Fastify**; base de datos **PostgreSQL**.
- Visor con **PDF.js** y **StPageFlip**.
- Despliegue con **Docker** (compatible con Dokploy, Coolify o Kubernetes).
- Repositorio único (*monorepo*) con *npm workspaces*.

## Consecuencias

Cualquier organización puede usarlo y modificarlo. Las mejoras de terceros no están obligadas a regresar al proyecto (si se quisiera obligarlo, la alternativa es AGPL-3.0).
