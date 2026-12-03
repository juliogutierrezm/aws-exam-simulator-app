# Contrato HTTP de CloudCase Hub

Contrato observado en handlers TypeScript y rutas de `infra/terraform/environments/dev/api.tf`. La especificación formal está en [openapi.yaml](openapi.yaml). Si divergen, verificar primero código/rutas del árbol y corregir documentación en el mismo cambio.

## Convenciones comunes

- Las rutas requieren `Authorization: Bearer <AccessToken>` de Cognito; API Gateway valida issuer y audience antes de invocar Lambda. `GET /questions` y `GET /questions/availability` son rutas autenticadas. El backend deriva propiedad de `requestContext.authorizer.jwt.claims.sub`; no enviar `userId`.
- Respuestas JSON de Lambda pasan por `shared/http/jsonResponse.ts`: `Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store` y cuerpo `JSON.stringify`. Errores de authorizer/integración generados directamente por API Gateway pueden usar otros headers/cuerpos.
- CORS de Terraform permite `http://localhost:4200`, métodos `GET`, `POST`, `PUT`, `OPTIONS`, headers `authorization`, `content-type`, credenciales desactivadas y `max_age=3600`. No está configurado para producción.
- Los errores devueltos por handlers Lambda usan `{ "message": "..." }` y las cabeceras de `jsonResponse.ts`. Rechazos del JWT authorizer y errores de integración generados directamente por API Gateway no los construye `jsonResponse`; su cuerpo/cabeceras no están fijados por los handlers. Algunas rutas también devuelven 401 desde Lambda si falta `sub` en el contexto. Respuestas de registros históricos incluyen nullables y defaults descritos por sus campos.
- IDs y valores de los ejemplos son ficticios; `<JWT>` y `api-id` son placeholders.
- Los archivos de `tests/api/responses/` son snapshots históricos, no un contrato generado automáticamente. Algunos no coinciden con los handlers actuales: por ejemplo, `questions-response.json` no incluye `catalogVersion` y `result-response.json` no refleja todos los campos que hoy proyecta `getResult`. Para esta documentación prevalece el handler/DTO/helper actual; las diferencias de fixture no se usan para reducir el schema.

## Rutas

| Método y ruta                                                                                | Éxito | Uso                                                           |
| -------------------------------------------------------------------------------------------- | ----: | ------------------------------------------------------------- |
| `GET /questions`                                                                             |   200 | Catálogo público paginado y filtrado.                         |
| `GET /questions/availability`                                                                |   200 | Conteo de preguntas disponibles por tipo de selección.        |
| `POST /attempts`                                                                             |   201 | Crear examen o práctica.                                      |
| `GET /attempts/{attemptId}`                                                                  |   200 | Estado y respuestas del propietario.                          |
| `GET /attempts/{attemptId}/questions`                                                        |   200 | Preguntas públicas fijadas al intento.                        |
| `PUT /attempts/{attemptId}/answers/{questionId}`                                             |   200 | Guardar selección y flag de revisión.                         |
| `POST /attempts/{attemptId}/complete`                                                        |   200 | Calcular y persistir resultado.                               |
| `POST /attempts/{attemptId}/cancel`                                                          |   200 | Cancelar un intento activo sin generar resultado.             |
| `GET /attempts/{attemptId}/result`                                                           |   200 | Resultado completado y revisión.                              |
| `GET /users/me/attempts`                                                                     |   200 | Historial autenticado.                                        |
| `GET /users/me/statistics`                                                                   |   200 | Resumen y rendimiento detallado.                              |
| `GET /attempts/{attemptId}/discussions/summary`                                              |   200 | Contadores agrupados de las preguntas del intento completado. |
| `GET /attempts/{attemptId}/questions/{questionId}/discussions`                               |   200 | Página de comentarios principales.                            |
| `GET /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies`  |   200 | Página de respuestas bajo demanda.                            |
| `POST /attempts/{attemptId}/questions/{questionId}/discussions/comments`                     |   201 | Crear comentario principal.                                   |
| `POST /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies` |   201 | Crear una respuesta.                                          |
| `PATCH/DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}` |   200 | Editar/eliminar lógicamente comentario propio.                |
| `PATCH/DELETE /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}`    |   200 | Editar/eliminar lógicamente respuesta propia.                 |
| `PUT/DELETE .../comments/{commentId}/vote` y `.../replies/{replyId}/vote`                    |   200 | Votar útil o retirar voto, idempotentemente.                  |

### `GET /questions`

Requiere AccessToken. Devuelve un catálogo sanitizado de preguntas publicadas de `ACTIVE_CATALOG_VERSION`; no incluye clave correcta ni feedback. Con `examId`, usa GSI1; sin él, el código usa `Scan`. Query parameters opcionales: `examId`, `certificationId`, `domain`, `service`, `concept`, `selectCount` (entero positivo), `limit` (entero positivo, default 50, máximo efectivo 100) y `nextToken` (opaco).

200 retorna `{items: CatalogQuestion[], nextToken: string | null}`. Cada pregunta del catálogo contiene `questionId`, `examId`, `certificationId`, `catalogVersion`, `bankIndex`, `examDomain`, `selectCount`, `question.scenario`, `question.options[{id,text}]`, `metadata` y `references`; el handler normaliza `metadata` y `references` a `{}` y `[]`. No contiene `correctAnswers` ni `feedback`. `GET /attempts/{attemptId}/questions` usa otro modelo: las preguntas asignadas omiten `bankIndex`, `metadata` y `references`.

Errores Lambda: 400 `selectCount must be a positive integer`, `limit must be a positive integer`; 401 si el JWT authorizer rechaza la solicitud; 500 `Unable to retrieve questions`. El token de catálogo malformado no tiene conversión explícita a 400 y puede resultar en 500.

```http
GET /questions?examId=saa-e01&limit=50
Authorization: Bearer <JWT>
```

```json
{
  "items": [
    {
      "questionId": "saa-e01-q001",
      "examId": "saa-e01",
      "certificationId": "SAA-C03",
      "catalogVersion": "1.0.0",
      "bankIndex": 1,
      "examDomain": "secure-architectures",
      "selectCount": 1,
      "question": {
        "scenario": "Escenario de ejemplo",
        "options": [{ "id": "A", "text": "Opción" }]
      },
      "metadata": {},
      "references": []
    }
  ],
  "nextToken": null
}
```

### `GET /questions/availability`

Requiere AccessToken. Acepta `certificationId`, `examId`, `service`, `domain` y `concept`, con los mismos nombres/valores y reglas de coincidencia de `GET /questions`. Cuenta todas las páginas del catálogo y solo incluye registros `PUBLISHED` de `ACTIVE_CATALOG_VERSION`. Sin `examId` usa `Scan`; con `examId` consulta GSI1. La operación agrega en una sola pasada y proyecta solo campos necesarios para filtrar y agrupar.

200 devuelve estrictamente `{totalAvailable, bySelectCount}`, donde `bySelectCount` contiene conteos para las claves `1`, `2` y `3`. No se devuelven enunciados, opciones, respuestas correctas ni feedback. `totalAvailable` representa los filtros enviados, y cada valor de `bySelectCount` es el subconjunto de ese total para el tipo correspondiente. Un resultado con cero es una respuesta válida, distinta de errores HTTP. El `POST /attempts` conserva la validación definitiva frente a cambios concurrentes en el catálogo.

```http
GET /questions/availability?certificationId=SAA-C03&service=amazon-s3&domain=design-resilient-architectures
Authorization: Bearer <JWT>
```

```json
{ "totalAvailable": 12, "bySelectCount": { "1": 4, "2": 5, "3": 3 } }
```

La lectura tiene coste de una traversía paginada de Query o Scan según filtros; `ProjectionExpression` reduce los bytes transferidos, aunque DynamoDB factura lecturas según los elementos evaluados. No se crean tablas ni índices nuevos.

### `POST /attempts`

Crea y fija `questionIds` y `catalogVersion`. `certificationId` requerido no vacío. `mode` opcional (`EXAM|PRACTICE`, default `EXAM`). En EXAM, `examId` no vacío es requerido. En PRACTICE, `questionCount` entero 1–100 es requerido; `filters` opcional acepta `examId`, `domain`, `service`, `concept` como strings no vacíos y `selectCount` entero positivo. EXAM ordena por `bankIndex`; PRACTICE selecciona candidatos aleatoriamente.

201: `attemptId`, `certificationId`, `catalogVersion`, `mode`, `examId` (nullable), `filters`, `status=IN_PROGRESS`, `startedAt`, `questionCount`, `questionIds`.

Errores: 400 `Invalid JSON body`, `Invalid request body`, `mode must be EXAM or PRACTICE`, `certificationId is required`, `examId is required for EXAM mode`, `questionCount must be an integer between 1 and 100`, `filters must be an object`, `Invalid filter: {key}`, `selectCount must be a positive integer`, `Only {n} questions match the selected criteria`; 401 `Unauthorized`; 404 `No questions match the selected criteria`; 500 `Unable to determine catalog version` o `Unable to create attempt`.

```json
{
  "mode": "PRACTICE",
  "certificationId": "SAA-C03",
  "questionCount": 10,
  "filters": { "service": "amazon-s3", "selectCount": 2 }
}
```

### `GET /attempts/{attemptId}`

Devuelve metadatos y respuestas guardadas del propietario. 200 incluye `questionIds`, `answers[]` (`questionId`, `selectedAnswers`, `markedForReview`, `updatedAt`) y contadores de preguntas/respondidas/revisión. Defaults históricos: `mode=EXAM`, `catalogVersion=1.0.0`, `filters={}`; scores/contadores/fechas faltantes son `null` según el campo.

200 incluye `status`, `completedAt` y `cancelledAt`; `cancelledAt` es `null` para registros anteriores o estados no cancelados. Errores: 400 `attemptId is required`; 401 `Unauthorized`; 403 `Forbidden`; 404 `Attempt not found`; 500 `Unable to retrieve attempt`.

### `GET /attempts/{attemptId}/questions`

Recupera preguntas públicas por IDs y versión guardada en META (fallback histórico `1.0.0`). 200 contiene `attemptId`, certificación, versión, modo, `examId` nullable, `filters`, `status`, `questionCount`, `questions[]`. Las preguntas no exponen clave o feedback. Un intento cancelado no se puede reanudar y responde 409.

Errores: 400 `attemptId is required` o `Attempt has no assigned questions`; 401 `Unauthorized`; 403 `Forbidden`; 404 `Attempt not found`; 500 `Unable to retrieve attempt questions`.

### `PUT /attempts/{attemptId}/answers/{questionId}`

Solo actualiza pregunta asignada de intento `IN_PROGRESS`. El body JSON es opcional; omitido equivale a `{}`. Acepta `selectedAnswers?: string[]` (default `[]`, opción vacía limpia respuesta) y `markedForReview?: boolean` (default `false`). Rechaza tipos/IDs inválidos, duplicados o más opciones que `selectCount`. Escritura de ANSWER y `answerRevision` es transaccional.

200: `{message:"Answer updated", questionId, selectedAnswers, markedForReview, updatedAt}`.

Errores: 400 `attemptId and questionId are required`, `Invalid JSON body`, `Invalid request body`, `selectedAnswers must be an array of strings`, `markedForReview must be a boolean`, `Duplicate answers are not allowed`, `Question is not assigned to this attempt`, `Invalid answer option`, `A maximum of {n} answers is allowed`; 401 `Unauthorized`; 403 `Forbidden`; 404 `Attempt not found`; 409 `Attempt is not in progress` o `Unable to update answer because the attempt state changed or a concurrent operation occurred`; 500 `Unable to update answer`.

### `POST /attempts/{attemptId}/complete`

No requiere body. Recupera answer key por versión exacta, clasifica respuestas, calcula `score` 0–100 a dos decimales, cuenta sin responder, calcula duración y actualiza META con condición de propietario/estado/revisión.

200 devuelve datos de intento, `status=COMPLETED`, score y contadores, `startedAt`, `completedAt`, `durationSeconds`.

Errores: 400 `attemptId is required` o `Attempt has no assigned questions`; 401 `Unauthorized`; 403 `Forbidden`; 404 `Attempt not found`; 409 `Attempt is not in progress`, `Attempt changed during completion. Please retry.` o `Attempt changed or was already completed. Please retry.`; 500 `Unable to complete attempt`.

Una finalización doble concurrente permite una operación exitosa; la otra puede responder 409. Un cambio de respuesta en carrera también produce conflicto.

### `POST /attempts/{attemptId}/cancel`

No requiere body. Solo el propietario puede cancelar un intento `IN_PROGRESS`. Actualiza únicamente META a `status=CANCELLED` y guarda `cancelledAt`; conserva META y ANSWER, no calcula score ni crea resultado. Repetir la cancelación de un intento cancelado es idempotente y devuelve su `cancelledAt` original. Un intento ya completado responde 409.

La escritura está condicionada por propietario y estado. Guardado y finalización también exigen `IN_PROGRESS`, por lo que las carreras con cancelación se resuelven con una operación ganadora y un 409 para la otra. Ante un 409 o una respuesta de transporte incierta, el cliente debe consultar el estado remoto.

200: `{attemptId, status:"CANCELLED", cancelledAt}`. Errores: 400 `attemptId is required`; 401 `Unauthorized`; 403 `Forbidden`; 404 `Attempt not found`; 409 `Attempt is not in progress` o conflicto concurrente; 500 `Unable to cancel attempt`.

### `GET /attempts/{attemptId}/result`

Solo disponible cuando status es `COMPLETED`. Incluye preguntas, selección, `correctAnswers`, `isAnswered`, `isCorrect`, feedback y metadata. El cliente no debe mostrar el resultado durante la sesión activa.

Errores: 400 `attemptId is required` o `Attempt has no assigned questions`; 401 `Unauthorized`; 403 `Forbidden`; 404 `Attempt not found`; 409 `Attempt is not completed`; 500 `Unable to retrieve attempt result`. En registros legacy, `score` o `completedAt` pueden no estar presentes si el atributo no existía.

### `GET /users/me/attempts`

Query parameters opcionales: `certificationId`, `examId`, `service`, `domain`, `concept`, `mode` (`EXAM|PRACTICE`), `status` (`IN_PROGRESS|COMPLETED`), `selectCount` (entero positivo), `limit` (1–100, default 20), `nextToken` (máximo 4096 caracteres). Filtra el GSI1 por el usuario del JWT, en orden descendente.

200: `{items: UserAttempt[], count: number, nextToken: string | null}`. Los intentos `CANCELLED` se omiten del historial habitual y de las estadísticas. La paginación sigue avanzando por registros cancelados hasta completar la página visible o agotar su presupuesto de consulta; `nextToken` es opaco y ligado al usuario. La implementación puede devolver `items: []` con token; limita la búsqueda a 10 páginas DynamoDB por invocación.

Errores: 400 `Invalid filter: {key}`, `mode must be EXAM or PRACTICE`, `status must be IN_PROGRESS or COMPLETED`, `selectCount must be a positive integer`, `limit must be an integer between 1 and 100`, `Invalid pagination token`; 401 `Unauthorized`; 500 `Unable to retrieve user attempts`.

### `GET /users/me/statistics`

Query parameters opcionales: `certificationId` (si está presente, no vacío) y `mode` (`EXAM|PRACTICE`). 200: `generatedAt`, `filters`, `summary`, `performanceTrend[]`, `byCertification[]`, `byMode[]`, `performance`. Métricas sin datos son nullable. El resumen usa historial paginado; el rendimiento detallado analiza como máximo los 20 intentos completados más recientes y reporta cobertura/truncamiento.

Errores: 400 `Invalid certificationId` o `mode must be EXAM or PRACTICE`; 401 `Unauthorized`; 500 `Unable to retrieve user statistics`.

### Question Discussions

Todas las rutas requieren JWT Cognito, un `sub` válido, y un `attemptId` cuyo META pertenece al usuario autenticado, tiene `status=COMPLETED`, y contiene la pregunta en la versión indicada. `catalogVersion` es query requerido para las rutas por pregunta. Esto incluye preguntas correctas, incorrectas y omitidas. La ruta summary obtiene versión e IDs de META y solo acepta intentos completados propios.

`GET /attempts/{attemptId}/discussions/summary` devuelve `{attemptId,catalogVersion,items,commentCount,replyCount}`; `items` contiene `{questionId,commentCount,replyCount}`. Usa BatchGet sobre las claves de metadatos conocidas, reintenta `UnprocessedKeys` hasta cinco veces y devuelve 0 cuando el META de discusión no existe.

`GET .../discussions` lista comentarios en orden descendente por fecha; `GET .../comments/{commentId}/replies` lista respuestas ascendentes. Ambos aceptan `limit` (default 20, máximo 50) y `nextToken`. Respuesta: `{items,nextToken}`. Cada item devuelve `id`, `parentCommentId`, `authorAlias`, `content`, `helpfulCount`, `replyCount`, `hasVoted`, `isOwner`, `status`, `createdAt`, `updatedAt` y `version`. `isOwner` se calcula comparando el autor privado con el sujeto JWT autenticado; no se devuelve el identificador de autor. Siempre es falso para tombstones. Las conversaciones se cargan a demanda al expandir; no hay llamada HTTP por pregunta en la carga de revisión.

Las publicaciones reciben `catalogVersion` por query y JSON `{requestId,commentId|replyId,content}`. Para respuesta, `parentCreatedAt` es query y el `commentId` padre está en la ruta. El texto se recorta, se almacena como texto plano, no puede quedar vacío ni superar 2.000 caracteres. UUID de solicitud y de entidad son obligatorios. Existe un intervalo mínimo de 5 segundos entre publicaciones de cada usuario; el rechazo es 429 `{message,retryAfterSeconds}` con `Retry-After`, ambos indican los segundos restantes.

La idempotencia se acota por usuario y `requestId`. La huella SHA-256 cubre `questionId`, `catalogVersion`, tipo de participación, padre de una respuesta y contenido normalizado; `attemptId` solo autoriza el acceso al hilo y no forma parte de su identidad. La misma huella devuelve el recurso original; una huella distinta responde 409 sin escribir. Los registros temporales antiguos sin huella se actualizan de manera perezosa y condicional cuando el recurso activo permite reconstruir una huella coincidente. Discrepancias, tombstones legacy o datos insuficientes responden 409. No se ejecutan migraciones masivas.

Los alias `Aprendiz-{10 dígitos hex}` se crean aleatoriamente y se persisten durante la primera publicación en el elemento privado `USER#{sub}/PROFILE`; jamás se deriva del username, email o sub. `PATCH` recibe `{expectedVersion,content}`. `DELETE` recibe `createdAt` y `expectedVersion` por query; para respuestas también `parentCommentId` y `parentCreatedAt`. El servidor comprueba `authorSub` contra JWT y cambia el contenido activo a tombstone. Las operaciones DELETE repetidas son idempotentes.

Rutas de voto reciben `createdAt` por query; votos sobre respuestas también requieren `parentCommentId`. PUT y DELETE no requieren body y devuelven `{helpfulCount,voted}`. La clave `VOTE#{discussionPK}#{itemSK}` / `USER#{sub}` y transacciones condicionales imponen un voto por usuario y mantienen el contador ante concurrencia. Votos existentes se conservan cuando el contenido se elimina; no se aceptan votos nuevos sobre tombstones.

Contadores activos se ajustan en la misma transacción que crear/eliminar. El tombstone del comentario principal permanece como marcador, oculta alias/contenido y conserva respuestas anteriores; ya no acepta respuestas, votos ni ediciones. Eliminar una respuesta decrementa una sola vez el contador de respuestas. Errores principales: 400 entrada/token inválido, 401 JWT, 403 intento/propietario, 404 recurso, 409 carrera/estado y 429 frecuencia. Los IDs, `createdAt`, `parentCommentId` y `parentCreatedAt` que aparecen en patch/delete/vote forman la clave directa DynamoDB; no se hace búsqueda por Scan ni por ID no indexado.

## Guía de manejo HTTP

`400` corregir entrada; `401` iniciar/renovar sesión; `403` no cambiar a otro usuario; `404` resolver entidad no disponible; `409` volver a leer estado real antes de reintentar; `429` esperar los segundos indicados en `retryAfterSeconds` (también presentes en `Retry-After`); `500` fallo interno recuperable. El formato de errores generado por authorizer/API Gateway no está cubierto por `jsonResponse`.
