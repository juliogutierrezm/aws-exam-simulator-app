# Validación del backend Question Discussions en AWS DEV

- **Fecha:** 2 de diciembre de 2026 (America/Mexico_City)
- **Rama:** `feature/question-discussions`
- **Resultado de primera ejecución:** **Incompleta; faltaba autenticación segura.**
- **Resultado tras continuación autenticada:** **Operaciones principales aprobadas; quedan decisiones y pruebas acotadas antes de autorizar Angular.**

## Resumen ejecutivo

Se completó una revisión de solo lectura de la configuración de DEV y se ejecutaron las pruebas locales disponibles. La tabla DynamoDB está `ACTIVE`, la Lambda `Active`, el bundle local coincide con el SHA-256 desplegado, las 13 operaciones están detrás del authorizer JWT y el plan de Terraform informó `No changes`. Las solicitudes sin JWT a las 13 operaciones devolvieron `401`.

No se pudo realizar la parte autenticada con las dos cuentas autorizadas: el secreto proporcionado quedó expuesto en el texto de la conversación y no hay disponible aquí un canal seguro para introducirlo en el cliente de autenticación. No se reutilizó ni se copió el secreto. Por ello quedan sin verificar autorización contextual con intentos, lecturas/escrituras, alias, votos, contadores, concurrencia, errores de Lambda y datos persistidos. La ausencia de estas pruebas no equivale a un fallo funcional; sí impide aceptar el backend para iniciar Angular.

## Alcance y seguridad de la auditoría

- Región consultada: `us-east-1`; recursos identificados: API Gateway, Lambda `cloudcase-hub-dev-discussions`, tabla `cloudcase-hub-dev-discussions`.
- Se hicieron lecturas AWS y solicitudes HTTP sin autenticación, además de preflight CORS. No se escribió en AWS, no se invocaron operaciones autenticadas, no se crearon intentos ni contenido de prueba y no se tocó DynamoDB directamente.
- No se cambió código funcional, Terraform, frontend, feature flag ni recursos desplegados. No se hizo commit, push ni merge.
- No se registran identificadores de cuentas, intentos, preguntas de prueba, tokens, headers de autorización ni secretos.

## Evidencia y resultados

| Área | Estado | Evidencia |
|---|---|---|
| Estado AWS | PASS | Tabla `ACTIVE`; Lambda `Active`, `LastUpdateStatus=Successful`; configuración de límites y nombres de tablas presentes. |
| Artefacto | PASS | SHA-256 base64 del ZIP local igual a `CodeSha256` de Lambda; no se muestra el digest en este informe. |
| Rutas/autorización | PASS (solo sin JWT) | Las 13 operaciones API Gateway usan autorización `JWT` y apuntan a la integración de la Lambda de discusiones. Solicitudes sin JWT devolvieron `401` en todos los casos. |
| CORS | PASS | Preflight `OPTIONS` para `PATCH` y `DELETE` devolvió `204`; permite origen de desarrollo local, autorización/contenido y los métodos declarados. No se probó CORS desde el dominio productivo. |
| IAM | PASS (estático) | Rol dedicado; política inline limita DynamoDB a `GetItem`, `BatchGetItem`, `Query`, `PutItem`, `UpdateItem`, `DeleteItem` sobre la tabla de discusiones y `GetItem` en tablas existentes de usuario/contenido. No aparece `Scan`; `AWSLambdaBasicExecutionRole` es la única política administrada adjunta observada. No se verificaron permisos efectivos ejecutando transacciones autenticadas. |
| TTL | PASS (configuración) | TTL `expiresAt` habilitado. La distribución de atributos TTL en registros permanentes no se pudo inspeccionar de forma autenticada ni mediante lectura de datos del foro. |
| Logs/errores/latencia | NOT_TESTED | El grupo `/aws/lambda/cloudcase-hub-dev-discussions` no existe en el momento de la auditoría y no había métricas `Errors` en la ventana consultada. Las solicitudes sin JWT fueron rechazadas antes de Lambda, así que no generan evidencia de ejecución, errores internos ni latencias de operaciones. |
| Pruebas backend | PASS | `backend`: Vitest, 7 archivos, 29 pruebas aprobadas. |
| Typecheck/build backend | PASS | `npm run typecheck` y `npm run build` terminaron con código 0. |
| Regresión Angular | PASS (suite automatizada) | Suite existente: 128/128 aprobadas. No sustituye las comprobaciones autenticadas de endpoints existentes solicitadas. |
| Terraform | PASS (local/no mutante) | `terraform validate` válido; `terraform plan -refresh=false -input=false`: `No changes`. El plan no refrescó recursos AWS. No se aplicó Terraform. |
| Flujos reales autenticados | BLOCKED | No se dispuso de ingreso seguro de credenciales. Se requiere un mecanismo interactivo seguro para completar las pruebas con las dos cuentas. |

### Comportamiento IAM transaccional

La política desplegada no concede `dynamodb:ConditionCheckItem`. El código revisado usa `TransactWriteItems` con miembros `Put`, `Update` y `Delete` y expresiones de condición; no se encontró un miembro de transacción `ConditionCheck` independiente. Las operaciones transaccionales `Put`/`Update`/`Delete` se autorizan por los permisos de item correspondientes. Esta conclusión es estática: la ausencia de denegaciones reales de AWS queda **NOT_TESTED** porque la Lambda no se invocó con JWT.

## Operaciones comprobadas sin JWT

Cada método enumerado recibió una solicitud sin token y devolvió `401` (evidencia sanitizada; se omitieron valores de entrada y headers):

1. `GET /attempts/{attemptId}/discussions/summary`
2. `GET /attempts/{attemptId}/questions/{questionId}/discussions`
3. `POST /attempts/{attemptId}/questions/{questionId}/discussions/comments`
4. `GET /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies`
5. `POST /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies`
6. `PATCH /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}`
7. `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}`
8. `PATCH /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}`
9. `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}`
10. `PUT /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/vote`
11. `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/vote`
12. `PUT /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}/vote`
13. `DELETE /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}/vote`

`401` confirma que el API Gateway no deja pasar peticiones anónimas. No confirma permisos de usuario ni respuestas de negocio de la Lambda.

## Casos pendientes / bloqueados

Quedan pendientes todos los casos que requieren JWT: intento propio completado (incluyendo pregunta correcta), acceso cruzado entre cuentas, intento ajeno/activo/cancelado/inexistente, pregunta no incluida y versión incorrecta; campos de identidad falsificados; ausencia de datos privados en respuestas; alias estable y seudónimo; lectura y publicación compartidas; edición/eliminación propia frente a ajena; tombstones y respuestas preservadas; votos y carreras; rate limit de 5 segundos; límites de contenido; idempotencia; cursores/paginación/orden; resumen agrupado y consistencia por `catalogVersion`; trazabilidad de registros; respuestas HTTP del contrato; logs, errores, latencia y endpoints previos autenticados.

No se probó el comportamiento de escritura, por lo que no se produjo basura de auditoría que requiera borrado. Las pruebas futuras deben publicar texto claramente marcado como DEV y eliminarlo lógicamente por la API; conservar IDs de trazabilidad en un canal restringido, nunca en logs públicos.

## Hallazgos

### Bloqueo — credenciales sin mecanismo seguro

Las pruebas entre cuentas requieren autenticarse. El texto original contenía una contraseña en claro, por lo que no debe volver a transcribirse a comandos, archivos o logs. Hace falta un flujo de entrada interactivo aprobado para introducir las credenciales directamente en el cliente de autenticación. No se solicita volver a compartir el secreto por chat.

### Observabilidad no demostrada

No había grupo de logs ni métricas de ejecución en la ventana consultada. Una invocación autenticada controlada deberá confirmar que se crean logs, no incluyen JWT/claims privados y exponen fallos y latencias de manera útil.

### Limitación del plan

El plan de Terraform se ejecutó con `-refresh=false`; compara configuración con estado local/remoto existente sin consultar el estado real de AWS. La comprobación de estado real se hizo por AWS CLI en los recursos indicados. No debe interpretarse el plan como una prueba de ausencia de drift externo.

## Recomendación

**No autorizar todavía la integración Angular.** Primero completar la matriz de [question-discussions-test-matrix.md](question-discussions-test-matrix.md) con sesiones seguras de ambas cuentas y datos de prueba creados por API; después revisar consistencia DynamoDB, logs y regresiones de endpoints autenticados. El feature flag debe permanecer deshabilitado hasta esa aprobación.

## Continuación autenticada — 2 de diciembre de 2026

Se retomaron los casos pendientes usando dos contextos aislados de Chrome DevTools. El usuario introdujo las credenciales manualmente. Los access tokens se leyeron y utilizaron solo dentro de la ejecución de página; no se devolvieron a herramientas, archivos, logs ni este informe. Ambas sesiones se cerraron al finalizar. No se cambiaron código, infraestructura, feature flags ni recursos AWS.

### Resultado funcional

- Se ejecutaron las **13 operaciones autenticadas**: lecturas 200, publicaciones 201, edición/borrado y votos 200.
- A y B usaron intentos completados que compartían pregunta/version. B leyó el comentario de A y publicó una respuesta. En otra pregunta se confirmó un resultado correcto; publicar y leer su discusión devolvió 201/200. La autorización no depende de si la respuesta fue correcta.
- B obtuvo 403 al leer el resumen del intento de A y al editar/eliminar su comentario; A obtuvo 403 al editar/eliminar una respuesta de B. Pregunta no incluida y versión incorrecta: 403. Intento inexistente: 404.
- Se enviaron campos falsos de identidad en un body; no alteraron al propietario y no aparecieron en la respuesta. Los alias fueron estables por cuenta, distintos entre A/B y con forma seudónima. Las respuestas públicas no incluyeron `authorSub`, username, email, `userId`, `sub` ni tokens.
- Reintento de POST con el mismo `requestId` devolvió 201 con el mismo ID/fecha, sin duplicar item ni contador. La misma clave en otra pregunta devolvió 409. Con payload diferente dentro de la misma partición se devolvió el recurso original con 201, sin otra escritura; la especificación no define expresamente si este caso debe ser 409 y queda pendiente de decisión.
- Dos publicaciones inmediatas de la misma cuenta: primera 201, segunda 429 sin crear recurso. El cuerpo del error fue correcto. Chrome `fetch` no pudo leer `Retry-After`; tampoco había `Access-Control-Expose-Headers`. El handler fuente prepara ese header, pero no se confirmó su presencia en el wire desde el browser. La aplicación no podrá consumir el tiempo de espera hasta aclararlo.
- Validaciones: vacío y 2.001 caracteres devolvieron 400; exactamente 2.000 se aceptaron. Límites 0/51 y cursor inválido: 400. Intentar responder a una respuesta: 409 sin cambiar los contadores.
- Un payload `<script>` se aceptó como cadena JSON literal y se eliminó lógicamente inmediatamente. No se ejecutó ni insertó en DOM. El renderizado seguro no se probó porque Angular queda fuera de esta etapa; deberá usarse interpolación de texto y verificarse con prueba XSS.
- La paginación con `limit=1` confirmó comentarios del más reciente al más antiguo y respuestas del más antiguo al más reciente. Los cursores continuaron correctamente ambas páginas.
- PUT/DELETE de votos repetidos fueron idempotentes. Dos PUT concurrentes sobre una respuesta devolvieron 200/contador 1; dos DELETE concurrentes, 200/contador 0; `hasVoted` pasó true→false.
- DELETE concurrente del comentario principal devolvió 200 en ambas solicitudes. El tombstone ocultó texto/alias y conservó sus dos respuestas activas. Al borrar las respuestas, los contadores bajaron de dos a uno y cero. Votar comentario/respuesta borrados devolvió 409.
- Los resúmenes finales de A y B devolvieron cero comentarios/respuestas para todas las preguntas. Lecturas directas `GetItem` por clave conocida confirmaron metadatos en cero y tombstones permanentes sin `expiresAt`. No se usó `Scan` ni se modificó DynamoDB directamente.

### Contratos y regresión

Las 13 operaciones observadas fueron: summary GET 200; lista de comentarios GET 200; crear comentario POST 201; lista de respuestas GET 200; crear respuesta POST 201; editar/borrar comentario PATCH/DELETE 200; editar/borrar respuesta PATCH/DELETE 200; PUT/DELETE de voto en comentario y respuesta 200.

Se volvieron a comprobar disponibilidad (`examId`), intento, preguntas del intento, resultado, historial y estadísticas autenticados; todos devolvieron 200. Los requests cross-origin desde `localhost:4200` funcionaron con GET/POST/PATCH/PUT/DELETE y sus preflights.

### Logs y latencia

En la ventana UTC desde `2026-12-03T03:20:00Z`, CloudWatch devolvió 327 eventos de la Lambda: 0 eventos con error, 0 `AccessDeniedException`, 0 errores transaccionales registrados y 0 coincidencias con patrones de JWT, email, username, `authorSub` o headers Bearer. `AWS/Lambda Errors` sumó 0. En 19 buckets de un minuto, el promedio por bucket fue 13,5–477,8 ms, duración máxima 807,8 ms y máximo p95 por bucket 800,5 ms. Son agregados, no latencias desglosadas por operación.

### Trazabilidad y limpieza

Se reutilizaron intentos completados; no se crearon ni cancelaron intentos. IDs de prueba, sin datos de cuenta ni credenciales:

| Cuenta | Intento | Pregunta/version | Participación | Estado final |
|---|---|---|---|---|
| A | `9344a79e-43d7-4e0a-8520-044daad0fd10` | `saa-e07-q004` / `1.0.0` (respondida correctamente) | Comentario `6578c1db-fbbe-4794-84c4-b79b250a6038`; pruebas de texto literal/rate también tombstoneadas. | Tombstones; resumen 0/0. |
| A | `31687ab1-76da-46e9-b254-4a7f3ad6e767` | `saa-e05-q019` / `1.0.0` | Comentarios `9397d27e-e8f4-422b-8f7e-3a56ef540d13`, `a728f9a7-fbaf-4504-ab49-ad9bf14819fc`. | Tombstones; resumen 0/0. |
| B | `7e3ca0a0-eaef-419e-951b-e045797f6a47` | `saa-e05-q019` / `1.0.0` | Comentario `bc8c5e12-0bfc-4c95-a958-547a3cab20dd`; respuestas `36f868d6-bd65-4130-af18-5ca189cc4376`, `ff5e8d17-5fb5-4139-a6f5-3f24ff804244`. | Tombstones; resumen 0/0. |

Las participaciones se eliminaron lógicamente por API. Las claves idempotentes temporales expiran por TTL. Los ítems permanentes revisados no tienen TTL.

IDs de comentarios de probes adicionales, todos bajo el intento A y la pregunta `saa-e07-q004`, también tombstoneados por API: `c0205d2b-9f92-4e2f-93f0-6bd16eef134c` (texto literal), `0272fc30-7ef3-4e19-83c2-a2cb2980d41d`, `a9981c08-0e4f-4d72-85c3-fd7c01225a35` y `2b66d500-95bb-4d0b-a7f5-3958f499b0ad` (probes del límite de publicación/header). Los segundos posts bloqueados por 429 no dejaron comentarios.

### Casos sin evidencia

- No se disponía de intentos activos/cancelados reutilizables. No se crearon fixtures adicionales porque ya había intentos completos aptos. Esa autorización queda **NOT_TESTED**.
- No se pudo inducir `UnprocessedKeys` de `BatchGetItem`; el comportamiento queda probado solo por pruebas automatizadas/mocks.
- Renderizado DOM/XSS sigue **NOT_TESTED** hasta integrar Angular.
- No se distinguió si `Retry-After` falta en el response raw o está oculto por CORS; sí se confirmó que JavaScript no puede leerlo.

## Recomendación actual

La ejecución autenticada en DEV **pasa operaciones principales, autorización por intento completado, ownership, persistencia, contadores, votos, paginación, tombstones y regresión autenticada**. No se observó error IAM/Lambda ni fuga en logs.

Mantener `questionDiscussions` deshabilitado hasta revisar dos decisiones: exponer `Retry-After` a JavaScript o acordar que el cliente use solo el cuerpo 429; y definir el comportamiento para reusar `requestId` con payload distinto en la misma conversación. No se inició Angular. Los estados activo/cancelado y el renderizado seguro se agregan a la etapa correspondiente.

## Correcciones del Bloque A — 2 de diciembre de 2026

Este apéndice conserva la evidencia de la ejecución DEV anterior y distingue el código fuente actual del artefacto que aún está desplegado. No se ejecutaron escrituras ni despliegues en AWS durante esta etapa.

- El handler local devuelve ahora `retryAfterSeconds` en el JSON 429 y conserva `Retry-After`. No se modificaron CORS ni Terraform para exponer esa cabecera. El comportamiento del bundle corregido en el navegador queda pendiente de regresión DEV.
- Los nuevos registros de idempotencia guardan una huella SHA-256 sobre pregunta, versión, tipo de participación, padre de respuesta y contenido normalizado. Igual solicitud reproduce el recurso; una reutilización con distinto contenido o contexto devuelve 409.
- Los registros legacy sin huella se actualizan solo durante un reintento verificable, con `UpdateItem` condicional. No hay migración masiva. Si el recurso ya fue editado/eliminado o faltan campos que impidan reconstruir la huella original, la solicitud responde 409 de forma conservadora.
- Se añadieron pruebas de autorización para intentos `IN_PROGRESS` y `CANCELLED`; ambos se rechazan antes de leer conversaciones.
- Validación local: 8 archivos/37 pruebas de backend, typecheck, build, `terraform validate` y plan completo con refresh. El plan muestra únicamente `aws_lambda_function.discussions` actualizado en sitio (0 add, 1 change, 0 destroy). No se guardó ni aplicó el plan.

El código desplegado en DEV todavía no contiene estas correcciones. Se requiere el despliegue controlado por el desarrollador y, después, repetir únicamente los casos de matriz marcados para la regresión de correcciones. Hasta completar esa validación no se autoriza comenzar Angular; el feature flag sigue deshabilitado.

## Cierre Bloque A y regresión focalizada — 3 de diciembre de 2026

El desarrollador confirmó el despliegue manual en DEV (Lambda `Active`, actualización exitosa) y el SHA-256 del ZIP local coincide con el `CodeSha256` desplegado: `zRbMIAVUHxr0GdugqHJ1SR5l8fDBv2VkSqV12OlrGz8=`. No se repitió el plan ni se hizo despliegue.

### Evidencia focalizada autenticada

- Intento de práctica de una pregunta creado por API normal. Summary y POST de discusión devolvieron 409 en estado `IN_PROGRESS`; tras cancelarlo por API (200), summary y POST también devolvieron 409 en estado `CANCELLED`.
- En intento completado reutilizado, el primer comentario devolvió 201. Reintento equivalente devolvió el mismo ID y `createdAt`; reutilizar el `requestId` con contenido distinto devolvió 409. Reutilizarlo como respuesta y desde otra pregunta/versión contextual autorizada devolvió 409.
- Publicación inmediata posterior devolvió 429 con `retryAfterSeconds: 5`. Después de superar el intervalo se publicó con 201.
- Voto de respuesta y desvoto devolvieron 200 y contadores 1→0. El summary reflejó los elementos y, tras eliminar lógicamente respuesta y comentarios temporales por API, quedó 0 comentarios/0 respuestas.
- CloudWatch `/aws/lambda/cloudcase-hub-dev-discussions`: en ventana de 30 minutos, cero eventos coincidentes con `AccessDeniedException`, `TransactionCanceledException` o `ERROR`.

### Riesgos residuales trasladados a E2E

No se provocó concurrencia real con reintentos idénticos ni se identificó/alteró un registro idempotente legacy apto en DEV. Ambos quedan para auditoría E2E del foro; no se hicieron escrituras directas en DynamoDB. No se observaron defectos en las pruebas completadas. **Bloque A cerrado con estos riesgos documentados.**

## Finalización local Question Discussions — 3 de diciembre de 2026

- `isOwner` se calcula en cada proyección pública de comentarios/respuestas comparando `authorSub` con el sujeto autenticado. Nunca se serializa el identificador privado; los tombstones proyectan `isOwner=false`, alias/texto nulos y contador útil cero.
- Backend añadido: pruebas de ownership para comentarios y respuestas, autor distinto, privacidad de respuesta y tombstones. Resultado: Vitest 8 archivos, 39/39 pruebas; `npm run typecheck` y `npm run build` aprobados.
- Angular consume `isOwner` del servidor y solo habilita edición/eliminación para contenido propio activo, incluso al volver a cargar la conversación. El foro se retiró de resultados y permanece en la revisión detallada.
- Verificación frontend: 130/130 pruebas; `npx ng build` aprobado con warnings de budgets configurados para bundle inicial y estilos.
- `git diff --check` aprobado. `terraform validate` aprobado. `terraform plan -out question-discussions.tfplan` con refresh generó 0 add, 1 change, 0 destroy: actualización in-place de `aws_lambda_function.discussions`. Artefacto: `infra/terraform/environments/dev/question-discussions.tfplan`.
- No se ejecutó `terraform apply` ni despliegue. El plan queda para revisión/aplicación manual; la auditoría E2E se hará después del despliegue.

## Actualización E2E final — 3 de diciembre de 2026

El usuario confirmó el despliegue manual de backend DEV y se completó la regresión autenticada entre dos cuentas sobre la API desplegada, con Angular local. El cierre, los escenarios, el defecto menor corregido y los riesgos están consolidados en [`question-discussions-e2e-final.md`](question-discussions-e2e-final.md). Se comprobaron propiedad después de recarga, privacidad, edición/borrado, tombstones, 409/429, votos, idempotencia concurrente acotada, XSS y resúmenes 0/0 tras limpieza. Esta actualización no constituye una nueva auditoría general del backend.

La corrección de contador agregado es solo frontend local; backend no requirió cambios ni nuevo despliegue. El E2E dejó un intento completado adicional en historial A por no existir una operación de borrado de intentos. Las publicaciones nuevas quedaron tombstoneadas. El plan Terraform previo no se regeneró ni aplicó en esta etapa.
