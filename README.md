# CloudCase Hub

Aplicación Angular de preparación para AWS Certified Solutions Architect – Associate con un backend serverless en AWS para catálogo versionado, exámenes, prácticas, intentos, scoring e historial.

## Estado actual

- **Frontend Angular:** la aplicación existente todavía usa el dataset local y persistencia local para sus flujos principales; no está completamente integrada con Cognito y la API real.
- **Backend AWS DEV:** Terraform define Cognito, API Gateway HTTP API con JWT, Lambdas Node.js/TypeScript, DynamoDB y roles IAM. Las validaciones manuales reportadas se resumen en [Informe backend](docs/testing/backend-validation-report.md); no equivalen a certificación de producción.
- **Integración futura:** [handoff Angular](docs/development/frontend-integration.md).

## Empezar con el frontend

Requisitos documentados en el proyecto: Node.js 20+, npm 9+, Angular CLI 20+ y Chrome moderno para tests.

```bash
npm ci
npm run dev
```

`npm run dev` valida y prepara el dataset e iconos locales antes de servir Angular en `http://localhost:4200`. Para build frontend usa `npm run build`; para tests Angular `npm test`.

Las rutas visibles incluyen Home, Practice, Exam, Results, Review, Services y la galería técnica de iconos. El frontend guarda estado local versionado en `localStorage`.

## Backend

Consulta [backend/README.md](backend/README.md) para requisitos, typecheck/build y la limitación actual de pruebas. Para entender el sistema, usa esta documentación:

- [Arquitectura](docs/architecture/system-architecture.md)
- [Modelo de datos](docs/architecture/data-model.md)
- [Contrato HTTP](docs/api/api-contract.md) y [OpenAPI](docs/api/openapi.yaml)
- [Setup backend](docs/development/backend-setup.md)
- [Despliegue DEV](docs/development/deployment-guide.md)
- [Handoff de integración Angular](docs/development/frontend-integration.md)
- [Validación reportada](docs/testing/backend-validation-report.md)
- [Deuda técnica](docs/testing/technical-debt.md)
- [Roadmap](docs/roadmap.md)

Las auditorías de [docs/audits/](docs/audits/) se conservan como snapshots históricos de UX/frontend; algunas preceden la implementación actual del backend.

## Estructura del repositorio

- `src/`, `public/`, `data/`, `resources/`, `scripts/`: frontend Angular y sus datos/recursos locales.
- `backend/src/functions/`: handlers Lambda.
- `backend/src/application/`: casos de uso y acceso de aplicación a DynamoDB.
- `backend/src/infrastructure/`: clientes DynamoDB.
- `backend/src/shared/`: utilidades compartidas HTTP.
- `infra/terraform/`: bootstrap y entorno DEV.
- `tests/api/responses/`: snapshots de respuestas HTTP y fixtures de validación, no un runner de integración.
- `docs/`: arquitectura, API, desarrollo, pruebas y auditorías históricas.

## Alcance de este repositorio

La documentación describe la implementación que aparece en el árbol de trabajo y distingue esa arquitectura de la integración objetivo. No se deben inferir despliegues, credenciales o pruebas no documentados. El backend y el frontend tienen builds y suites de prueba independientes.
