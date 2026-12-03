# Arquitectura del sistema

## Estado de la arquitectura

**Base desplegada en DEV:** CloudCase Hub integra Angular 20 con Amazon Cognito y una HTTP API de API Gateway protegida por JWT. Once rutas existentes invocan Lambdas Node.js 24.x con acceso a DynamoDB. En `feature/question-discussions` se añade una Lambda/rutas y una tabla declaradas por Terraform; no se han aplicado ni desplegado estos recursos. Las Lambdas usan TypeScript y esbuild genera bundles CommonJS.

**Estado del frontend:** Angular autentica con Cognito, obtiene y renueva la sesión, adjunta el access token mediante un interceptor y protege las rutas privadas. Los intentos, respuestas, cancelaciones, resultados, historial y estadísticas se leen y persisten de forma remota. Los archivos estáticos conservan taxonomía, iconos y contenido de navegación; el banco privado de preguntas ya no se publica en el frontend. El componente de discusión y su mock se conservan detrás de una feature flag deshabilitada en DEV.

La integración vigente, sus flujos y limitaciones se detallan en [Frontend](../development/frontend-integration.md).

## Componentes y límites

- **Angular:** SPA integrada con Cognito y la API; conserva estado efímero de UI y preferencias locales, mientras DynamoDB es la fuente persistente de intentos y resultados.
- **Amazon Cognito User Pool:** identidad de usuarios. El cliente Terraform es público (`generate_secret = false`) y permite `ALLOW_USER_PASSWORD_AUTH` y `ALLOW_REFRESH_TOKEN_AUTH`.
- **API Gateway HTTP API:** enruta solicitudes; valida JWT usando el issuer del User Pool y la audiencia del cliente Cognito. El stage `$default` usa auto-deploy.
- **AWS Lambda:** handlers Node.js 24.x compilados desde TypeScript. Las capas `functions`, `application`, `infrastructure` y `shared` separan transporte, casos de uso, acceso a servicios y utilidades compartidas.
- **Amazon DynamoDB:** `content` y `user_data` existentes. Question Discussions añade una tabla independiente sin GSI, con alias, comentarios, respuestas, votos, contadores y rate limit.
- **AWS IAM y CloudWatch:** roles de ejecución limitan acceso a tablas; las políticas básicas de Lambda envían logs a CloudWatch. No se encontraron alarmas ni métricas de aplicación en Terraform.
- **Terraform:** código en `infra/terraform/bootstrap` y `infra/terraform/environments/dev`; el entorno usa proveedor AWS en `us-east-1` y backend remoto S3.

## Diagrama

```mermaid
flowchart LR
  Browser[Usuario / navegador]
  Angular[Angular SPA<br/>Cognito + API remota]
  Cognito[Cognito User Pool<br/>JWT]
  API[API Gateway HTTP API<br/>JWT authorizer]
  Lambda[Lambda Node.js 24<br/>TypeScript + esbuild]
  App[application<br/>casos de uso]
  Infra[infrastructure<br/>AWS SDK / DynamoDB]
  Shared[shared<br/>HTTP JSON]
  Content[(DynamoDB content)]
  Users[(DynamoDB user_data)]
  Discussions[(DynamoDB discussions<br/>propuesta Terraform, sin GSI)]
  IAM[IAM roles]
  CW[CloudWatch Logs]
  TF[Terraform]

  Browser --> Angular
  Angular --> Cognito
  Angular -->|Authorization: Bearer JWT| API
  Cognito -. issuer / audience .-> API
  API --> Lambda --> App --> Infra
  Lambda --> Shared
  Infra --> Content
  Infra --> Users
  Infra --> Discussions
  IAM -. autoriza .-> Lambda
  Lambda -. logs .-> CW
  TF -. administra .-> Cognito
  TF -. administra .-> API
  TF -. administra .-> Lambda
  TF -. administra .-> Content
  TF -. administra .-> Users
  TF -. declara, pendiente apply .-> Discussions
```

API Gateway permite CORS para `http://localhost:4200`, métodos `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` y headers `authorization`, `content-type`, con credenciales desactivadas. Terraform declara esta ampliación para CRUD de discusión; aún no está desplegada.

## Capas Lambda

| Capa              | Responsabilidad observada                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `functions/`      | Adapta eventos HTTP API v2, valida datos de entrada, obtiene `sub` de claims y construye respuestas. |
| `application/`    | Selección de preguntas, ciclo de vida de intentos, lectura/escritura, scoring e informes.            |
| `infrastructure/` | Crea clientes DynamoDB DocumentClient y valida variables de entorno de tablas.                       |
| `shared/`         | `http/jsonResponse.ts` serializa JSON y establece `Content-Type` y `Cache-Control`.                  |

## Flujos principales

```mermaid
sequenceDiagram
  participant U as Usuario
  participant C as Cognito
  participant A as Angular
  participant G as API Gateway
  participant L as Lambda
  participant D as DynamoDB

  U->>C: Inicia sesión
  C-->>A: AccessToken e IdToken
  A->>G: Request + Authorization: Bearer JWT
  G->>G: Valida firma, issuer y audience
  G->>L: Evento HTTP API v2 autenticado
  L->>L: Lee claims.sub y procesa caso de uso
  L->>D: Consulta / operación condicional o transaccional
  D-->>L: Registros
  L-->>A: JSON + status HTTP
```

El handler `health` existe para comprobación técnica y no forma parte de las once rutas de negocio documentadas. Cada ruta de negocio está configurada con `authorization_type = "JWT"`.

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

La definición en Terraform es la referencia para recursos, permisos, runtime, CORS y rutas. Las Lambdas existentes usan `TABLE_NAME`, `CONTENT_TABLE_NAME` y `ACTIVE_CATALOG_VERSION`; la Lambda de discusión añade `DISCUSSIONS_TABLE_NAME` y límites configurables de página, longitud y frecuencia. El valor activo DEV predeterminado es `1.0.0`; el código valida la variable como versión `MAJOR.MINOR.PATCH` en Terraform.
