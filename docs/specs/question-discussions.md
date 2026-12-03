# Especificación técnica: Question Discussions

**Estado:** Implementación backend y Angular completada localmente; validaciones locales aprobadas y plan DEV guardado para despliegue manual. La auditoría E2E final queda para después del despliegue.  
**Rama:** `feature/question-discussions`  
**Fecha:** 2026-12-02

## 1. Resumen

Question Discussions ofrece una conversación acotada por pregunta y versión del catálogo. Incluye comentarios principales, respuestas con una sola profundidad, votos útiles, edición y eliminación lógica propias, alias seudónimo, contadores y paginación. No añade capacidades de red social ni altera el motor de exámenes.

El backend autoriza cada operación con un Access Token Cognito y un intento completado del mismo usuario que contenga la pregunta en la versión solicitada. La tabla de discusión es independiente, bajo demanda y no tiene GSI. Las consultas del foro no usan `Scan`.

## 2. Estado actual

- `QuestionDiscussionComponent` usa la API real; el resumen se solicita una vez por intento y comentarios/respuestas se cargan bajo demanda.
- `questionDiscussions` está habilitada en desarrollo local y deshabilitada en producción. El componente solo se monta en la revisión detallada de intentos completados, nunca en resultados ni sesiones activas.
- `CatalogQuestion`, `AttemptQuestion`, `ResultQuestion`, `AttemptState` y `AttemptResult` contienen `catalogVersion`. `AttemptResult.questions` incluye todas las preguntas, respondidas correcta o incorrectamente y omitidas.
- El registro META del intento contiene `userId`, `status`, `catalogVersion` y `questionIds`. El backend obtiene `userId` del claim JWT `sub`; el resultado se limita a intentos propios y completados.
- Cognito no tiene atributos ni flujo de perfil público configurados. `AuthService` conserva `userId` y `username`; este último no es adecuado para publicación porque podría ser un email.
- Las Lambdas son TypeScript/Node.js 24, API Gateway es HTTP API con authorizer JWT, DynamoDB usa DocumentClient, Terraform define cada integración/ruta y los tests del backend usan Vitest.

## 3. Requerimientos y reglas de negocio

1. Cada conversación queda identificada por `questionId` y `catalogVersion`; versiones distintas nunca comparten comentarios.
2. Los comentarios principales se listan de más reciente a más antiguo. Las respuestas se listan de más antigua a más reciente. No hay ranking ni orden por votos.
3. Todas las conversaciones aparecen contraídas al entrar a la revisión. Solo al expandir una se solicita su primera página de comentarios; las respuestas se solicitan al expandir el comentario correspondiente.
4. El resumen de contadores se obtiene en una operación agrupada por intento, evitando una petición por pregunta. Se recuperan los metadatos con `BatchGetItem` por las claves conocidas y se reintentan `UnprocessedKeys` con backoff limitado. Metadatos inexistentes producen contadores cero.
5. Lectura y escritura requieren un `attemptId` propio en estado `COMPLETED`, y la pregunta/version exacta debe figurar en dicho intento. Esto aplica a preguntas correctas, incorrectas y no respondidas.
6. `sub` solo se usa como identidad privada de propietario. El cliente no envía el propietario como autoridad. El alias se genera y persiste durante la primera publicación; no usa username, email, `sub` ni otro atributo privado y no cambia autenticación/registro.
7. Un comentario o respuesta admite hasta 2.000 caracteres después de normalizar/recortar whitespace. Se almacena texto plano, se rechaza vacío, no se acepta HTML ejecutable ni Markdown enriquecido.
8. Página inicial: 20 elementos. Máximo configurable: 50. Los tokens son opacos, ligados al contexto de pregunta/versión, padre, propietario y dirección de consulta; un token inválido responde 400.
9. Máximo un nivel de respuestas. No se permite responder a una respuesta.
10. Mínimo configurable de 5 segundos entre publicaciones por usuario, tanto comentarios principales como respuestas. Un conflicto de concurrencia devuelve 429 con `Retry-After` cuando sea aplicable.
11. Cada comentario/reply usa `requestId` UUID creado por el cliente. La huella SHA-256 determinista cubre `questionId`, `catalogVersion`, tipo de participación, padre (para respuestas) y contenido normalizado. Mismo requestId/huella devuelve el recurso original sin duplicar escrituras; una huella distinta devuelve 409. El `attemptId` autoriza la operación pero no forma parte de la identidad de la discusión. El ID de entidad no forma parte de la huella: regenerarlo en un retry sigue devolviendo el recurso original.
12. Un usuario puede registrar como máximo un voto útil por comentario. PUT repetido y DELETE repetido son idempotentes. No se puede votar un elemento borrado.
13. El autor puede editar o borrar lógicamente únicamente contenido propio y activo. Las actualizaciones incluyen versión/condición de estado para impedir carreras sobre elementos borrados.
14. Al borrar un comentario principal se convierte en tombstone, deja de contar como comentario activo, no recibe más respuestas/votos y conserva sus respuestas ya existentes, visibles bajo el contexto “comentario eliminado”. Los votos históricos se conservan; el tombstone no expone el alias/texto y su contador útil se devuelve como cero. Las respuestas existentes mantienen el contador de respuestas activas.
15. Al borrar una respuesta se convierte en tombstone y decrementa una sola vez el contador de respuestas activas. Los contadores del hilo y del resumen representan contenido activo, no tombstones. Toda transición de estado y su contador correspondiente se hace de forma transaccional/condicional.
16. Los errores y datos se devuelven sin información de identidad privada. El contenido se muestra en Angular como texto, nunca como HTML.

Los registros temporales de idempotencia creados antes de esta corrección pueden no incluir huella. Si apuntan a una participación activa con autor, requestId, contexto, tipo y contenido verificables, se reconstruye la huella solicitada y se agrega mediante `UpdateItem` condicional. Si la huella reconstruida no coincide, el ítem está tombstoneado o falta información necesaria, se responde 409 conservador. La actualización ocurre al recibir un retry; no hay migración masiva ni borrado directo de registros.

## 4. Arquitectura propuesta

- Tabla `cloudcase-hub-{environment}-discussions`, `PAY_PER_REQUEST`, claves `PK` y `SK`, sin GSI.
- Lambdas TypeScript en los directorios funcionales `backend/src/functions/discussions/` y casos de uso/repositorio en `backend/src/application/discussions/` y `backend/src/infrastructure/dynamodb/`.
- Rutas HTTP API con authorizer JWT. Cada handler obtiene `sub` del contexto JWT; `attemptId` es contexto, no identidad.
- El adaptador de autorización hace `GetItem` de `ATTEMPT#{attemptId}`/`META` en la tabla de intentos y valida propietario, estado, questionId y catalogVersion. Valida la pregunta publicada/versionada con `GetItem` en la tabla de contenido cuando la acción requiere una entidad individual.
- IAM de la función se limita a las tablas estrictamente requeridas: discusiones; META de intentos; pregunta/version de contenido. La tabla de discusiones permite Get/BatchGet/Query/Put/Update/Delete; las otras dos son de solo lectura `GetItem`. Las escrituras transaccionales se autorizan mediante estos permisos subyacentes. No se concede `Scan` ni acceso a índices.
- Alias del tipo `Aprendiz-{token aleatorio}` se crea una sola vez durante la primera publicación y se guarda en el elemento de perfil privado por `USER#{sub}`. La identidad nunca se incorpora al alias.

## 5. Patrones de acceso y modelo DynamoDB

### Claves

| Entidad                     | PK                                                          | SK                                              | Campos principales                                                                                                                                 |
| --------------------------- | ----------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Metadatos de conversación   | `DISCUSSION#QUESTION#{questionId}#VERSION#{catalogVersion}` | `META`                                          | `activeCommentCount`, `activeReplyCount`, `updatedAt`                                                                                              |
| Comentario principal        | misma PK de conversación                                    | `COMMENT#{createdAt}#{commentId}`               | `commentId`, `authorSub`, `authorAlias`, `content`, `helpfulCount`, `activeReplyCount`, `status`, `createdAt`, `updatedAt`, `version`, `requestId` |
| Respuesta                   | misma PK de conversación                                    | `REPLY#{parentCommentId}#{createdAt}#{replyId}` | `replyId`, `parentCommentId`, autor/alias, texto, votos, estado, fechas, versión, requestId                                                        |
| Voto                        | `VOTE#{discussionPK}#{itemSK}`                              | `USER#{sub}`                                    | `targetSK`, `createdAt`, `active`                                                                                                                  |
| Perfil privado              | `USER#{sub}`                                                | `PROFILE`                                       | `publicAlias`, `createdAt`                                                                                                                         |
| Límite de publicación       | `USER#{sub}`                                                | `RATE#POST`                                     | `lastPostAt`, `requestId`                                                                                                                          |
| Idempotencia de publicación | `USER#{sub}`                                                | `REQUEST#{requestId}`                           | `resourcePK`, `resourceSK`, `requestFingerprint` SHA-256, creación y `expiresAt` a 24 horas                                                        |

Los identificadores de comentario/respuesta son UUID y se generan en el cliente por solicitud. La fecha UTC tiene precisión de milisegundos. Los comentarios usan `Query` con `begins_with(SK, 'COMMENT#')` y orden descendente; las respuestas usan `begins_with(SK, 'REPLY#{parentId}#')` y orden ascendente. Los tokens codifican el `LastEvaluatedKey` junto al contexto de pregunta/versión, padre, usuario y dirección; el servidor valida partición y prefijo. El cliente conserva `createdAt`, `parentCommentId` y `parentCreatedAt` para localizar directamente registros en edición, eliminación, votos y respuestas. Los registros de idempotencia expiran a las 24 horas por TTL.

### Accesos

| Necesidad                        | Operación DynamoDB                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Verificar intento y autorización | `GetItem` consistente en tabla user-data por `ATTEMPT#{attemptId}` / `META`.                                                               |
| Comprobar pregunta y versión     | `GetItem` consistente en content por `QUESTION#{id}` / `VERSION#{version}`.                                                                |
| Contadores para intento          | `BatchGetItem` de claves `DISCUSSION...` / `META`, lotes de hasta 100 y reintentos acotados de claves no procesadas; clave ausente = cero. |
| Página de comentarios            | `Query` por PK de conversación y prefijo `COMMENT#`, descendente.                                                                          |
| Página de respuestas             | `Query` por PK de conversación y prefijo del comentario padre, ascendente.                                                                 |
| Estado de voto propio            | `GetItem` por partición de voto y `USER#{sub}`.                                                                                            |
| Crear comentario/reply           | Transacción condicional: reservar rate limit, crear contenido si no existe, incrementar contador activo, crear/leer alias si falta.        |
| Reintentar publicación           | `GetItem` de requestId/recurso; huella coincidente devuelve el original. El registro legacy coincidente se actualiza con `UpdateItem` condicional. |
| Editar                           | `UpdateItem` con condiciones de propietario, status activo y versión esperada.                                                             |
| Borrar                           | Transacción condicional: transición activo→tombstone y decremento de contador correspondiente.                                             |
| Votar/desvotar                   | Transacción sobre elemento de voto y `helpfulCount`, condicionada por inexistencia/existencia; duplicados responden al estado actual.      |

La tabla es por pregunta/version para dar acceso eficiente a hilos; una pregunta de alto tráfico podría convertirse en partición caliente. No se propone GSI hasta que mediciones DEV demuestren un problema que justifique cambiar el particionado.

## 6. Contrato HTTP propuesto

Todas las rutas requieren `Authorization: Bearer <AccessToken>`. Los handlers proyectan `{message}` para errores y aplican los headers JSON actuales. Un 429 incluye `{message,retryAfterSeconds}` en JSON y la cabecera `Retry-After` cuando el limitador calcula el tiempo restante.

| Método y ruta                                                                                                                   | Propósito                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /attempts/{attemptId}/discussions/summary`                                                                                 | Contadores agrupados de las preguntas exactas del intento completado.                        |
| `GET /attempts/{attemptId}/questions/{questionId}/discussions?catalogVersion=&limit=&nextToken=`                                | Página de comentarios y `nextToken`; incluye contadores y estado del usuario si corresponde. |
| `GET /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies?catalogVersion=&limit=&nextToken=`   | Página de respuestas bajo demanda.                                                           |
| `POST /attempts/{attemptId}/questions/{questionId}/discussions/comments`                                                        | Crear comentario principal; body: `catalogVersion`, `requestId`, `content`.                  |
| `POST /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies`                                    | Crear respuesta de nivel 1; mismo body.                                                      |
| `PATCH /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}`                                           | Editar comentario principal; body: `catalogVersion`, `content`, `expectedVersion`.           |
| `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}?catalogVersion=&expectedVersion=`         | Eliminar lógicamente comentario propio.                                                      |
| `PATCH /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}`                                              | Editar respuesta propia; incluye `commentId`, `catalogVersion`, texto y versión esperada.    |
| `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}?commentId=&catalogVersion=&expectedVersion=` | Eliminar lógicamente respuesta propia.                                                       |
| `PUT /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/vote`                                        | Registrar voto útil idempotente.                                                             |
| `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/vote`                                     | Retirar voto idempotente.                                                                    |
| `PUT/DELETE .../discussions/replies/{replyId}/vote?commentId=`                                                                  | Registrar/retirar voto sobre respuesta.                                                      |

Respuestas previstas: 200 lectura/actualización, 201 creación, 400 entrada/token inválido, 401 JWT inválido, 403 propietario/contexto no autorizado, 404 intento/pregunta/contenido no encontrado, 409 versión/estado concurrente, 429 rate limit, 500 error interno. El resumen incluye `attemptId`, `catalogVersion`, `items[{questionId, commentCount, replyCount}]` y total. Elementos sin conversación retornan cero.

## 7. Integración Angular implementada

El cliente API tipado integra resumen agrupado, páginas, publicaciones, edición, eliminación y votos. Todas las discusiones inician contraídas; comentarios y respuestas se obtienen bajo demanda. La revisión incluye preguntas correctas, incorrectas y omitidas. `isOwner` proviene de la proyección autenticada del servidor y controla edición/eliminación solo en contenido activo; resultados y sesiones activas no muestran el foro. Producción mantiene el flag deshabilitado.

## 8. Pruebas y aceptación

- Unitarias de casos de uso/validación: trim, vacío, 2.000/2.001 caracteres, límite/página, parentId, cursor, UUID, timing de 5 segundos y contenido tombstone.
- Seguridad: sub ausente, usuario distinto, intento incompleto/cancelado, pregunta no asignada, versión distinta, entidad inexistente y escritura sobre contenido de otro usuario.
- DynamoDB/concurrencia: publicación duplicada/reintento, votos PUT/DELETE repetidos, edición/borrado simultáneo, contadores sin doble incremento/decremento, replies en tombstone, `BatchGet` ausente y reintentos de `UnprocessedKeys` agotados.
- Contrato: pruebas de handlers y snapshots OpenAPI para métodos, seguridad, parámetros, esquemas y respuestas.
- Infraestructura: `terraform fmt -check`, `terraform validate` y `terraform plan` sin apply.
- Aceptación: pruebas backend/Angular, typecheck/build y Terraform validate/plan pasan; documentación coincide con handlers/Terraform; no aparece `Scan` en los casos de uso de discusión; no se modifica el motor de evaluación ni se ejecuta apply/despliegue.

## 9. Complejidad, riesgos y decisiones

Complejidad estimada: **alta** para backend/infraestructura (transacciones, idempotencia, cursores y autorización contextual), **media** para frontend/pruebas/contrato.

Riesgos principales: partición caliente por pregunta popular, límite de 100 elementos/transacciones de DynamoDB, solicitudes concurrentes sobre el rate limit y coste de leer el intento/pregunta para cada operación. La implementación debe mantener transacciones dentro de los límites de DynamoDB y devolver 409/429 previsibles ante carreras. Los casos de uso del foro nunca usan `Scan`.

No quedan decisiones de producto pendientes. El plan guardado es solo para revisión y despliegue manual; no se aplicó. La auditoría E2E final se realizará después de ese despliegue.

## 10. Orden de implementación

1. Backend/API, tablas y permisos quedaron implementados en los cambios locales existentes.
2. Se completó la integración Angular acotada a la revisión y el contrato público `isOwner`.
3. Se ejecutaron las suites, typecheck/build, `git diff --check`, Terraform validate y plan DEV guardado sin apply.
4. Tras el despliegue manual, ejecutar la auditoría E2E final y cerrar los riesgos documentados de concurrencia e idempotencia legacy.
