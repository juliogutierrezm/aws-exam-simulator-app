# Arquitectura del sistema

## Estado de la arquitectura

**Desplegado en DEV según el estado reportado del proyecto:** el código Terraform inspeccionado define un Amazon Cognito User Pool y cliente web, una HTTP API de API Gateway con JWT authorizer, nueve rutas autenticadas y funciones Lambda Node.js 24.x que acceden a DynamoDB. Las funciones tienen roles IAM con permisos diferenciados; AWSLambdaBasicExecutionRole permite enviar logs a CloudWatch. El código fuente es TypeScript y esbuild genera bundles CommonJS para Lambda. Terraform administra los recursos del entorno DEV. Esta auditoría fue estática; no consultó el estado vivo de AWS.

**Estado del frontend:** Angular 20 mantiene actualmente su flujo principal sobre archivos JSON publicados y progreso local. No se encontró un cliente Angular conectado a Cognito o a las rutas reales. El componente de discusión usa datos mock. Las auditorías bajo `docs/audits/` son snapshots históricos del frontend; por ejemplo, `current-app-state.md` describe su estado en septiembre de 2026 y no debe leerse como inventario actual del backend.

**Arquitectura objetivo:** conectar Angular con Cognito para obtener JWT y con la HTTP API para que los intentos, respuestas y puntuaciones persistentes provengan del backend. La futura integración está descrita en [Frontend](../development/frontend-integration.md); este documento no afirma que ya exista.

## Componentes y límites

- **Angular:** aplicación web SPA; el estado y dataset actuales siguen siendo en gran medida locales.
- **Amazon Cognito User Pool:** identidad de usuarios. El cliente Terraform es público (`generate_secret = false`) y permite `ALLOW_USER_PASSWORD_AUTH` y `ALLOW_REFRESH_TOKEN_AUTH`.
- **API Gateway HTTP API:** enruta solicitudes; valida JWT usando el issuer del User Pool y la audiencia del cliente Cognito. El stage `$default` usa auto-deploy.
- **AWS Lambda:** handlers Node.js 24.x compilados desde TypeScript. Las capas `functions`, `application`, `infrastructure` y `shared` separan transporte, casos de uso, acceso a servicios y utilidades compartidas.
- **Amazon DynamoDB:** tabla `content` separada de `user_data` para desacoplar catálogo y datos de usuario.
- **AWS IAM y CloudWatch:** roles de ejecución limitan acceso a tablas; las políticas básicas de Lambda envían logs a CloudWatch. No se encontraron alarmas ni métricas de aplicación en Terraform.
- **Terraform:** código en `infra/terraform/bootstrap` y `infra/terraform/environments/dev`; el entorno usa proveedor AWS en `us-east-1` y backend remoto S3.

## Diagrama

```mermaid
flowchart LR
  Browser[Usuario / navegador]
  Angular[Angular SPA<br/>dataset y progreso locales]
  Cognito[Cognito User Pool<br/>JWT]
  API[API Gateway HTTP API<br/>JWT authorizer]
  Lambda[Lambda Node.js 24<br/>TypeScript + esbuild]
  App[application<br/>casos de uso]
  Infra[infrastructure<br/>AWS SDK / DynamoDB]
  Shared[shared<br/>HTTP JSON]
  Content[(DynamoDB content)]
  Users[(DynamoDB user_data)]
  IAM[IAM roles]
  CW[CloudWatch Logs]
  TF[Terraform]

  Browser --> Angular
  Angular -. integración objetivo .-> Cognito
  Angular -. Authorization: Bearer JWT .-> API
  Cognito -. issuer / audience .-> API
  API --> Lambda --> App --> Infra
  Lambda --> Shared
  Infra --> Content
  Infra --> Users
  IAM -. autoriza .-> Lambda
  Lambda -. logs .-> CW
  TF -. administra .-> Cognito
  TF -. administra .-> API
  TF -. administra .-> Lambda
  TF -. administra .-> Content
  TF -. administra .-> Users
```

Las líneas punteadas al frontend representan la integración futura; no son tráfico ya implementado por Angular. API Gateway permite CORS actualmente para `http://localhost:4200`, métodos `GET`, `POST`, `PUT`, `OPTIONS` y headers `authorization`, `content-type`, con credenciales desactivadas.

## Capas Lambda

| Capa | Responsabilidad observada |
|---|---|
| `functions/` | Adapta eventos HTTP API v2, valida datos de entrada, obtiene `sub` de claims y construye respuestas. |
| `application/` | Selección de preguntas, ciclo de vida de intentos, lectura/escritura, scoring e informes. |
| `infrastructure/` | Crea clientes DynamoDB DocumentClient y valida variables de entorno de tablas. |
| `shared/` | `http/jsonResponse.ts` serializa JSON y establece `Content-Type` y `Cache-Control`. |

## Flujos principales

```mermaid
sequenceDiagram
  participant U as Usuario
  participant C as Cognito
  participant A as Angular (objetivo)
  participant G as API Gateway
  participant L as Lambda
  participant D as DynamoDB

  U->>C: Inicia sesión
  C-->>A: JWT (integración objetivo)
  A->>G: Request + Authorization: Bearer JWT
  G->>G: Valida firma, issuer y audience
  G->>L: Evento HTTP API v2 autenticado
  L->>L: Lee claims.sub y procesa caso de uso
  L->>D: Consulta / operación condicional o transaccional
  D-->>L: Registros
  L-->>A: JSON + status HTTP
```

El handler `health` existe para comprobación técnica y no forma parte de las nueve rutas de negocio documentadas. Cada ruta de negocio está configurada con `authorization_type = "JWT"`.

### Crear y resolver un intento

```mermaid
flowchart TD
  Start[Angular solicita intento] --> Mode{mode}
  Mode -->|EXAM| Exam[Busca preguntas de examId y certificationId]
  Mode -->|PRACTICE| Practice[Aplica filtros y questionCount]
  Exam --> Catalog[Consulta solo catálogo publicado y versión activa]
  Practice --> Catalog
  Catalog --> Select[EXAM conserva bankIndex; PRACTICE elige aleatoriamente]
  Select --> Persist[Guarda META con questionIds y catalogVersion]
  Persist --> Session[GET estado + GET preguntas públicas]
  Session --> Reload[Recarga recupera el mismo attemptId]
  Reload --> Session
  Session --> Answer[PUT selectedAnswers y markedForReview]
  Answer --> Tx[Transacción: actualiza ANSWER y answerRevision]
  Tx --> Session
  Session --> Complete[POST complete]
  Complete --> Read[Lee respuestas y answer key de versión fijada]
  Read --> Score[Servidor calcula correct/incorrect/unanswered, score y duración]
  Score --> Conditional{owner, IN_PROGRESS y revision coinciden?}
  Conditional -->|sí| Done[Persiste COMPLETED y responde HTTP 200]
  Conditional -->|no / carrera| Conflict[HTTP 409 y cliente vuelve a leer estado]
  Done --> Result[GET result incluye correctAnswers y feedback]
  Session --> Cancel[POST cancel]
  Cancel --> CancelConditional{owner y status IN_PROGRESS?}
  CancelConditional -->|sí| Cancelled[Persiste CANCELLED y cancelledAt sin score]
  CancelConditional -->|no / carrera| Conflict
```

La carga de preguntas para una sesión activa no devuelve las respuestas correctas. El resultado posterior a completar sí; la finalización verifica revisión y estado para evitar sobrescribir una respuesta concurrente o aceptar dos finalizaciones.

### Historial y estadísticas

```mermaid
flowchart LR
  Client[Cliente con JWT] --> History[GET /users/me/attempts]
  Client --> Stats[GET /users/me/statistics]
  History --> Claim[Lambda toma Cognito sub]
  Stats --> Claim
  Claim --> GSI[Query GSI1 por USER#sub, orden descendente]
  GSI --> Filters[Filtra historial y página con nextToken opaco]
  Filters --> Page[items, count, nextToken]
  Filters --> Summary[Summary sobre historial paginado]
  Filters --> Detail[Detalle de rendimiento de hasta 20 intentos completados recientes]
  Summary --> Response[Respuesta JSON no-store]
  Detail --> Response
```

El GSI es eventualmente consistente; los filtros de historial son aplicación-side. Una página puede estar vacía con token presente. El detalle informa `coverage.truncated` si el historial completado supera el límite analizado.

## Fuentes de configuración

La definición en Terraform es la referencia para recursos, permisos, runtime, CORS y rutas. Las variables de ejecución relevantes son `TABLE_NAME`, `CONTENT_TABLE_NAME` y `ACTIVE_CATALOG_VERSION`, inyectadas por Terraform a las funciones que las requieren. El valor activo DEV predeterminado es `1.0.0`; el código valida la variable como versión `MAJOR.MINOR.PATCH` en Terraform.
