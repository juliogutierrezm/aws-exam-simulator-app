# Handoff: integración futura de Angular

Este documento prepara la integración; Angular todavía no consume el backend. La interfaz actual obtiene preguntas y respuestas correctas de JSON locales y guarda sesiones/progreso en `localStorage`. La API es la autoridad para seleccionar preguntas, persistir respuestas, evaluar y conservar historial.

## Responsabilidades y Cognito

- El cliente Angular debe autenticar con el Cognito User Pool mediante el App Client público configurado en Terraform (`generate_secret = false`). El cliente no tiene ni debe incluir un client secret. Los IDs públicos del pool/client y la URL de API son configuración por entorno, no credenciales secretas.
- Enviar el **AccessToken** vigente como `Authorization: Bearer <AccessToken>` a los nueve endpoints. El HTTP API valida issuer y audience del User Pool antes de invocar Lambda.
- El **IdToken** representa la identidad/autenticación y puede servir para mostrar atributos del usuario en la UI; no es el token acordado para autorizar llamadas a esta API.
- Mantener la sesión renovable usando el refresh token/Cognito SDK mientras la sesión sea válida. AccessToken e IdToken expiran según la configuración del User Pool/Cognito; obtener tokens renovados antes de una llamada cuando sea posible.
- Ante HTTP 401, intentar una renovación de sesión una vez si hay refresh token válido; repetir la solicitud solo después de renovar. Si la renovación falla o la sesión expiró, cerrar sesión y mostrar el acceso.
- Al cerrar sesión o perder la sesión, borrar tokens del almacén de autenticación y limpiar el estado específico del usuario en memoria y `localStorage` (intento activo, progreso e historial). Conservar preferencias no ligadas a identidad, como tema, solo si se decide expresamente.

## Matriz de integración por flujo

| Funcionalidad | Artefactos Angular existentes y responsabilidad actual | Fuente actual | Endpoint/servicio objetivo | Acción | Dependencias | Riesgos o incompatibilidades |
|---|---|---|---|---|---|---|
| Autenticación | No hay servicio Cognito, guard ni interceptor | Ninguna | Cognito User Pool + API Gateway JWT | Implementar | App Client público, configuración por entorno, almacenamiento/renovación de tokens | `environment.ts` no tiene URL API ni Cognito; no incluir client secret. API espera AccessToken. |
| Catálogo y filtros | `DataService`; `PracticeComponent`, `HomeComponent`, `QuizSessionComponent`, `ReviewComponent`, `ResultsComponent`; modelos `Question`, `AwsService`, `Concept`, `ExamDomain` | `/data/questions.json`, `services.json`, `domains.json`, `concepts.json` | `GET /questions` para preguntas; conservar datasets estáticos solo para taxonomía/iconos si aplica | Adaptar | Mapeo snake_case local a camelCase API; paginación y JWT | Catálogo requiere autenticación y está sanitizado; no incluye clave ni feedback. El catálogo local actual contiene respuestas correctas. |
| Generación de exámenes | `PracticeComponent`, `QuizGeneratorService` | Filtrado y selección aleatoria del catálogo local | `POST /attempts` con `mode=EXAM`, `examId`, `certificationId` | Sustituir | Selector backend, catálogo publicado/versionado | Examen generado localmente hoy; contrato no ofrece configuración de duración. |
| Generación de prácticas | `PracticeComponent`, `QuizGeneratorService` | Filtros locales por servicio/dominio/concepto/selectCount y selección local | `POST /attempts` con `mode=PRACTICE`, `questionCount`, `filters` | Sustituir | `GET /questions` opcional para conteos/UX; filtros aceptados por backend | `selectCount` positivo; el backend limita preguntaCount a 1–100 y puede rechazar criterios con pocas coincidencias. |
| Sesión activa y reanudación | `QuizSessionService`, `SessionActionsService`, `QuizSessionComponent`, `QuizSession`, `QuizConfig` | Señales/memoria y `LocalProgressService` en `localStorage` | `POST /attempts`, `GET /attempts/{attemptId}`, `GET /attempts/{attemptId}/questions` | Sustituir persistencia local y adaptar presentación | `attemptId`, AccessToken, sincronización de preguntas/respuestas | En recarga se debe recuperar el intento; no regenerar IDs ni asumir que toda respuesta está en caché local. Intentos históricos incompletos pueden tener datos nullable/defaults. |
| Persistencia de respuestas y revisión | `QuizSessionService.answer/toggleMarked`, `LocalProgressService` | Estado local | `PUT /attempts/{attemptId}/answers/{questionId}` | Sustituir | Pregunta asignada, estado `IN_PROGRESS`, sincronización/reintentos | `selectedAnswers` plural es un array; preservar selección vacía para limpiar y enviar `markedForReview`. Conflictos 409 requieren reconciliar estado. |
| Temporizador | `ExamTimerService`, `QuizSessionComponent` | Reloj local, cuenta regresiva configurable y cronómetro | No hay endpoint/campo de duración backend; `startedAt` y `completedAt` determinan `durationSeconds` | Adaptar | Decisión de producto sobre timer UI | El backend no impone límite temporal ni finaliza al expirar el reloj local; hora del cliente no define el resultado. |
| Evaluación y feedback | `QuizEvaluationService`, `QuizSessionComponent`; `Question` incluye `source_correct_answers`, `generated_correct_answers` y `feedback` | Claves del JSON local; feedback inmediato en práctica | `PUT` guarda respuestas; `POST /attempts/{attemptId}/complete` calcula resultado | Sustituir evaluación definitiva; adaptar feedback | Backend answer key privado y estado completo | No usar catálogo local como alternativa para obtener claves correctas, clasificar respuestas, puntuar ni decidir resultado definitivo. El backend actual no ofrece feedback inmediato durante prácticas activas. |
| Resultado y revisión | `ResultsComponent`, `ReviewComponent`, `reviewGroups`, `QuizResult` | `LocalProgressService` y lookup de preguntas desde JSON local | `GET /attempts/{attemptId}/result` después de completar | Sustituir fuente/resultados; adaptar vista | Completar intento, recuperar preguntas/result | El endpoint devuelve la clave/feedback solo tras completar; campos legacy como `score`/`completedAt` pueden faltar en resultado histórico. |
| Historial | `HomeComponent`, `LocalProgressService` | Hasta 20 resultados en `localStorage` | `GET /users/me/attempts` | Sustituir | Paginación opaca, filtros y sesión | Página vacía puede traer `nextToken`; continuar por token. Estados incompletos pueden no tener conteos de evaluación. |
| Estadísticas | `HomeComponent`, `ResultsComponent` calculan métricas locales | Resultados locales y catálogo local por servicio | `GET /users/me/statistics` | Sustituir | Historial propio y lecturas de intentos/preguntas server-side | Resumen general recorre historial paginado; `performance` analiza como máximo los 20 completados recientes y puede reportar cobertura/truncamiento. |
| Foro mock | `QuestionDiscussionComponent`, modelo y `question-discussion.mock.ts` | Fixture codificada en TypeScript | No hay endpoint de foro | Conservar como mock o implementar en una fase separada | Decisión de alcance y servicio futuro | Datos/identidades son ficticios; no presentarlos como comentarios persistidos o de usuarios reales. |

## Flujo de integración previsto

1. Autenticar con Cognito y adjuntar AccessToken a cada ruta protegida, incluido `GET /questions`.
2. Consultar catálogo sanitizado para filtros/UX si se necesita; el backend selecciona preguntas al crear el intento.
3. Crear intento con `POST /attempts`; guardar el `attemptId` asociado al usuario.
4. Cargar estado y preguntas mediante `GET /attempts/{attemptId}` y `GET /attempts/{attemptId}/questions`.
5. Guardar respuestas y flags mediante `PUT /attempts/{attemptId}/answers/{questionId}`.
6. Finalizar con `POST /attempts/{attemptId}/complete`; mostrar el resultado del servidor y obtener detalle con `GET /attempts/{attemptId}/result`.
7. Leer historial y estadísticas desde `/users/me`; mantener `nextToken` opaco.

```mermaid
sequenceDiagram
  participant UI as Angular
  participant Auth as Cognito
  participant API as HTTP API
  participant DB as DynamoDB
  UI->>Auth: sign-in / refresh
  Auth-->>UI: AccessToken e IdToken
  UI->>API: POST /attempts (Bearer AccessToken)
  API-->>UI: attemptId + status
  UI->>API: GET /attempts/{id}/questions
  API-->>UI: preguntas asignadas sin answer key
  UI->>API: PUT answer (repetible)
  API-->>UI: respuesta persistida
  UI->>API: POST /attempts/{id}/complete
  API-->>UI: score calculado en servidor
  UI->>API: GET result / history / statistics
```

## Decisiones y compatibilidad pendientes

- **Feedback de prácticas:** el backend no ofrece evaluación ni feedback inmediato durante una práctica activa; `GET result` es posterior a completar. Acordar si la UI cambia el momento del feedback.
- **Temporizador:** no existe límite de duración impuesto por el backend ni campo de duración en `POST /attempts`. El frontend puede mostrar un reloj, pero su expiración no obliga al servidor a completar el intento.
- **Históricos incompletos:** acordar presentación de intentos `IN_PROGRESS` y campos nullable/default, incluyendo contadores, score, fecha de finalización y duración.
- **Cobertura de estadísticas:** `summary`, tendencia y agrupaciones se derivan del historial paginado; el rendimiento detallado tiene límite de 20 intentos y expone `coverage.truncated`/conteos analizados. No asumir que tienen la misma cobertura.
- **Filtros/taxonomía:** servicios, conceptos y patrones arquitectónicos pueden superponerse entre metadata y navegación de UI. Definir una normalización antes de mapear cada filtro a las dimensiones backend.
- **401 y cierre:** errores de JWT de API Gateway pueden no compartir el formato `{message}` de Lambda; renovar una vez, limpiar estado del usuario si falla y regresar a autenticación.
- El backend calcula duración entre timestamps de servidor al crear y completar. `GET /questions` y preguntas de intento no exponen `correctAnswers` ni feedback; no consultar JSON local para suplirlos.

| HTTP | Manejo recomendado |
|---|---|
| 400 | Mostrar validación y corregir la entrada. |
| 401 | Renovar AccessToken una vez; si falla, cerrar sesión y limpiar el estado asociado al usuario. El cuerpo puede diferir entre API Gateway y Lambda. |
| 403 | Mostrar falta de acceso; nunca enviar o cambiar `userId` desde cliente. |
| 404 | Resolver intento/preguntas no disponibles y volver al flujo correspondiente. |
| 409 | Volver a consultar `GET /attempts/{attemptId}` y reconciliar antes de reintentar. |
| 500 | Mostrar error recuperable; preservar `attemptId` para recuperar el estado del servidor. |

Para rutas, schemas y errores detallados, consulta [Contrato API](../api/api-contract.md) y [OpenAPI](../api/openapi.yaml).
# Disponibilidad de prácticas

La pantalla de configuración consulta `GET /questions/availability` con `certificationId=SAA-C03` y los filtros activos de servicio y dominio. La consulta incluye las mismas credenciales JWT que el resto de `ApiService`. El backend devuelve conteos del catálogo activo publicado; el cliente nunca infiere disponibilidad a partir de una muestra paginada de preguntas.

El selector de tipo usa los conteos `bySelectCount.1`, `.2` y `.3`; “Todas” usa `totalAvailable`. El total mostrado refleja el tipo elegido y los filtros. El selector permite enteros desde 1 hasta `min(disponibilidad, 100)`, límite vigente de `POST /attempts`. Se comparte una solicitud en vuelo por combinación y se cachean resultados en memoria durante la vida del componente. Las respuestas tardías quedan descartadas por secuencia de solicitud. Si el filtro nuevo reduce el máximo, se ajusta la selección existente. El intento vuelve a validar la disponibilidad en servidor al comenzar.

La carga, el error de red y el resultado cero son estados separados; no se debe interpretar error como cero preguntas.

## Criterios de aceptación para AWS DEV

Con `ACTIVE_CATALOG_VERSION=1.0.0`, validar la respuesta real de `GET /questions/availability` autenticado:

| Filtros | Total | Única | Múltiple (2) | Múltiple (3) |
|---|---:|---:|---:|---:|
| `certificationId=SAA-C03` | 520 | 434 | 71 | 15 |
| `certificationId=SAA-C03&service=amazon-s3` (servicio principal o mencionado) | 152 | 128 | 23 | 1 |

Estos números son criterios de validación de datos actuales de DEV, no valores del catálogo ni defaults del código. Esta corrección se valida localmente; la comparación con Lambda/DynamoDB DEV requiere ejecutar la prueba HTTP después de actualizar el despliegue y no se realiza aquí.
