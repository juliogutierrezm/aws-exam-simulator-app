# Modelo de datos DynamoDB

## Tablas e índices

Terraform ya declaraba dos tablas en `dynamodb.tf`, ambas `PAY_PER_REQUEST` y con GSI1. En la rama de Question Discussions se declara una tercera tabla separada en `discussions.tf`, `PAY_PER_REQUEST`, claves `PK`/`SK`, TTL de registros idempotentes y sin GSI. La nueva infraestructura no se ha aplicado.

| Tabla                                                      | Uso                                                                 | Partición y orden                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cloudcase-hub-dev-content` (`content`)                    | Preguntas versionadas y catálogo de exámenes                        | `QUESTION#{questionId}` / `VERSION#{catalogVersion}`. GSI1 agrupa preguntas por `EXAM#{examId}` y ordena por `QUESTION#{bankIndex}` (índice con padding como `001` en las fixtures).                                                                                                  |
| `cloudcase-hub-dev-user-data` (`user_data`)                | Metadatos y respuestas por intento                                  | `ATTEMPT#{attemptId}` / `META` o `ANSWER#{questionId}`. GSI1 agrupa metadatos por `USER#{userId}` y ordena `ATTEMPT#{startedAt}#{attemptId}`.                                                                                                                                         |
| `cloudcase-hub-dev-discussions` (`discussions`, declarada) | Conversaciones versionadas, votos, alias y control de publicaciones | Conversación `DISCUSSION#QUESTION#{questionId}#VERSION#{catalogVersion}` / `META`, `COMMENT#{createdAt}#{commentId}`, `REPLY#{parentCommentId}#{createdAt}#{replyId}`. Voto `VOTE#COMMENT#{id}` / `USER#{sub}`; alias, rate limit e idempotency keys bajo `USER#{sub}`. No tiene GSI. |

Los atributos son strings en las claves; el resto de los atributos de DynamoDB es schemaless. Los registros JSON de ejemplo siguientes describen los valores de aplicación, no la codificación AttributeValue `{S,N,M,L}` del protocolo DynamoDB.

## Entidad pregunta

```json
{
  "PK": "QUESTION#saa-e01-q001",
  "SK": "VERSION#1.0.0",
  "GSI1PK": "EXAM#saa-e01",
  "GSI1SK": "QUESTION#001",
  "questionId": "saa-e01-q001",
  "examId": "saa-e01",
  "certificationId": "SAA-C03",
  "catalogVersion": "1.0.0",
  "status": "PUBLISHED",
  "bankIndex": 1,
  "examDomain": "secure-architectures",
  "selectCount": 1,
  "question": {
    "scenario": "Escenario de ejemplo",
    "options": [{ "id": "A", "text": "Opción visible" }]
  },
  "correctAnswers": ["A"],
  "feedback": { "summary": "Explicación posterior" },
  "metadata": { "primary_services": ["amazon-s3"] },
  "references": ["https://docs.aws.amazon.com/"]
}
```

`correctAnswers` y `feedback` existen en el registro privado. El listado y el endpoint de preguntas de un intento proyectan únicamente campos públicos; el resultado posterior a completar el intento puede incluir la clave y feedback. El catálogo visible requiere `status = PUBLISHED` y la versión definida en `ACTIVE_CATALOG_VERSION`. El selector conserva la versión de los candidatos y exige una sola versión para crear el intento.

## Intento y respuestas

```json
{
  "PK": "ATTEMPT#attempt-uuid",
  "SK": "META",
  "attemptId": "attempt-uuid",
  "userId": "cognito-sub",
  "certificationId": "SAA-C03",
  "catalogVersion": "1.0.0",
  "mode": "PRACTICE",
  "examId": null,
  "filters": { "service": "amazon-s3", "selectCount": 1 },
  "questionIds": ["saa-e01-q001"],
  "questionCount": 1,
  "status": "IN_PROGRESS",
  "startedAt": "2026-11-26T18:00:00.000Z",
  "answerRevision": 1,
  "GSI1PK": "USER#cognito-sub",
  "GSI1SK": "ATTEMPT#2026-11-26T18:00:00.000Z#attempt-uuid"
}
```

Al descartar un intento, el registro META se conserva y pasa a `status: "CANCELLED"` con `cancelledAt`. Las respuestas ANSWER también se conservan para no borrar datos físicamente, pero un intento cancelado no se puede reanudar, modificar, finalizar ni consultar como resultado.

```json
{
  "PK": "ATTEMPT#attempt-uuid",
  "SK": "ANSWER#saa-e01-q001",
  "selectedAnswers": ["A"],
  "markedForReview": true,
  "updatedAt": "2026-11-26T18:05:00.000Z"
}
```

`userId` se copia del claim JWT `sub`; se comprueba antes de devolver o modificar un intento. La respuesta no duplica `userId`, porque su propiedad se verifica en el registro META dentro de la misma transacción.

## Patrones de acceso

| Operación                               | Acceso                                                                                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recuperar META                          | `GetItem` por PK/SK con lectura consistente.                                                                                                          |
| Leer todas las respuestas de un intento | `Query` de `user_data` por PK `ATTEMPT#{attemptId}`, lectura consistente.                                                                             |
| Guardar respuesta y avanzar revisión    | `TransactWrite`: actualiza META condicionalmente y actualiza la entidad ANSWER.                                                                       |
| Finalizar intento                       | `UpdateItem` condicional sobre META; propietario, estado y `answerRevision` deben coincidir.                                                          |
| Historial del usuario                   | `Query` de GSI1 por `USER#{userId}`, descendente por fecha, con token opaco codificado.                                                               |
| Listar preguntas del examen             | `Query` de GSI1 por `EXAM#{examId}`. Sin `examId`, el código usa `Scan`.                                                                              |
| Recuperar pregunta exacta               | `BatchGet` por pares `QUESTION#{id}` + `VERSION#{catalogVersion}`, `ConsistentRead: true`; se reintentan claves no procesadas hasta cinco reintentos. |

## Versionado, estados y compatibilidad

- `catalogVersion` forma parte de la clave primaria de contenido, por lo que una publicación nueva puede coexistir con versiones anteriores.
- Las nuevas consultas usan una versión activa; los intentos guardan la versión seleccionada para poder recuperar exactamente esas preguntas más tarde.
- `DRAFT` e inactivos no deben aparecer en el catálogo publicado según filtros del código. La prueba de visibilidad experimental está representada por fixtures locales en `tests/api/responses/catalog-qa/` y el resultado de esa prueba manual se resume en el informe de validación.
- Los registros antiguos pueden carecer de campos recientes. El adaptador usa defaults documentados por el código: `mode = EXAM`, `filters = {}`, `catalogVersion = 1.0.0`; deriva `questionCount` de `questionIds`, `totalQuestions` de `questionCount`, algunos contadores y `durationSeconds` cuando hay timestamps.
- Algunos campos de respuestas históricas se devuelven como `null`; el cliente no debe asumir que un intento incompleto tiene score o fecha de finalización.

## Concurrencia y límites

Cada edición de respuesta actualiza `answerRevision` y el elemento ANSWER en una transacción DynamoDB. La finalización toma una revisión esperada, vuelve a leer datos y hace un `UpdateItem` condicional; cambios simultáneos o doble finalización pueden resultar en HTTP 409. No se usa una transacción que abarque consulta de todas las preguntas, scoring y persistencia final.

`GSI1` es un índice secundario global y no ofrece lectura fuertemente consistente. Los filtros de historial se aplican en la aplicación tras consultar páginas del índice; la implementación puede devolver una página vacía con `nextToken`, limita la consulta del historial a diez páginas por invocación, y estadísticas detalladas analizan como máximo los 20 intentos completados más recientes. La consulta transversal del catálogo sin `examId` usa `Scan`; son límites conocidos del diseño actual, no garantías de escalabilidad.
