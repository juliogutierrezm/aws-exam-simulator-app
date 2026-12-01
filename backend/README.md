# Backend CloudCase Hub

Backend serverless TypeScript para el API de exámenes/prácticas. La arquitectura, esquema y contratos están descritos en la [documentación general](../README.md#backend).

## Comandos

Desde `backend/`:

```bash
npm ci
npx tsc --noEmit
npm run build
```

El build de esbuild genera bundles CommonJS en `backend/dist/`; Terraform empaqueta esos artefactos para Lambdas Node.js 24.x. Ejecuta el build antes de generar un Terraform plan que archive Lambdas.

`npm test` está configurado como `vitest run`, pero el paquete Vitest no figura en dependencias y no hay tests backend en este árbol; en el entorno auditado el comando no está disponible. Los tests Angular se ejecutan desde la raíz con `npm test` y no validan los handlers backend.

## Variables de entorno

En DEV Terraform inyecta `TABLE_NAME`, `CONTENT_TABLE_NAME` y, en las Lambdas que seleccionan/listan catálogo, `ACTIVE_CATALOG_VERSION`. El código requiere nombres de tablas al inicializar los clientes; la versión activa tiene default Terraform `1.0.0`. No hay DynamoDB Local, seed local ni `.env.example` configurados.

## Organización

- `src/functions/`: adapters/event handlers HTTP API v2.
- `src/application/`: reglas de casos de uso y operaciones DynamoDB.
- `src/infrastructure/dynamodb/`: DocumentClient y variables de tabla.
- `src/shared/http/`: `jsonResponse` reutilizable.

## Documentación

- [API](../docs/api/api-contract.md) · [OpenAPI](../docs/api/openapi.yaml)
- [Desarrollo](../docs/development/backend-setup.md) · [Despliegue DEV](../docs/development/deployment-guide.md)
- [Arquitectura](../docs/architecture/system-architecture.md) · [Modelo de datos](../docs/architecture/data-model.md)
- [Validación reportada y límites](../docs/testing/backend-validation-report.md)

Para credenciales/ejecución AWS, utiliza el perfil DEV autorizado y sigue la guía de despliegue. No guardes tokens, claves, estado Terraform o archivos de entorno privados en el repo.
