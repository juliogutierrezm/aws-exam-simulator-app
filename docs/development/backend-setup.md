# Desarrollo local del backend

## Requisitos observados

- Node.js compatible con runtime Node.js 24.x de Lambda.
- npm y acceso a instalar dependencias del paquete `backend/`.
- TypeScript y esbuild se instalan desde `backend/package-lock.json`.
- Para ejecutar operaciones reales se necesitan credenciales AWS con permisos de lectura/escritura adecuados y acceso a las tablas DEV. No existe emulador local ni configuración de tests de backend en el repositorio.

## Instalar, revisar tipos y compilar

```bash
cd backend
npm ci
npx tsc --noEmit
npm run build
```

`typecheck` ejecuta `tsc --noEmit`. `build` ejecuta `esbuild.config.mjs` y genera bundles CommonJS por función en `backend/dist/`; Terraform empaqueta esos archivos. Ejecuta el build después de cambiar backend y antes de `terraform plan`/`apply`.

`npm test` está declarado como `vitest run`, pero Vitest no aparece en `backend/package.json`/lockfile y no hay suite backend `.test.ts`/`.spec.ts`; en el entorno auditado el comando falla porque `vitest` no se reconoce. Las pruebas Angular que hay en `src/` no prueban las Lambdas.

## Variables de ejecución

Terraform inyecta los valores por función. Los handlers de usuario requieren `TABLE_NAME`; los handlers de contenido/selección que acceden al catálogo requieren `CONTENT_TABLE_NAME`; las consultas del catálogo y creación de intentos requieren además `ACTIVE_CATALOG_VERSION`. En DEV la variable Terraform predeterminada es `1.0.0` y debe cumplir `MAJOR.MINOR.PATCH`.

No hay configuración de DynamoDB Local, `.env.example` ni seed de catálogo en el repo. La inicialización de `client.ts`/`content.ts` falla temprano si falta el nombre de tabla. No uses datos productivos para probar localmente.

## AWS CLI y credenciales

Configura AWS CLI con el mecanismo autorizado por el equipo: `aws configure --profile <perfil-dev>` para un profile local, o `aws configure sso --profile <perfil-dev>` si la cuenta utiliza IAM Identity Center; inicia la sesión SSO cuando corresponda. Prefiere credenciales temporales. Antes de ejecutar Terraform confirma la identidad:

```bash
aws sts get-caller-identity --profile <perfil-dev>
```

En Git Bash puedes seleccionar el perfil para el proceso con `export AWS_PROFILE=<perfil-dev>`; en PowerShell usa `$env:AWS_PROFILE = '<perfil-dev>'`. Evita pegar access keys, session tokens o contraseñas en comandos, documentación, logs o archivos versionados. No guardes `terraform.tfstate`, planes con valores sensibles ni archivos `.tfvars` privados en Git.

## Estructura relevante

- `src/functions/`: handlers HTTP API v2.
- `src/application/`: casos de uso y comandos DynamoDB.
- `src/infrastructure/dynamodb/`: clientes y nombres de tablas.
- `src/shared/http/`: helper común de respuesta HTTP JSON.
- `esbuild.config.mjs`: entrypoints de build de las funciones.

La configuración de API, tablas, Cognito y roles está en `infra/terraform/environments/dev/`. Los snapshots existentes en `tests/api/responses/` son artefactos de validación; no constituyen un harness automatizado.
