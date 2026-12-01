# Informe de validación del backend

## Alcance y fuente de evidencia

Este informe documenta los resultados de validación manual de AWS DEV proporcionados para esta tarea y los artefactos locales encontrados en `tests/api/responses/`. No se ejecutaron llamadas a AWS ni pruebas funcionales al redactarlo. Los snapshots son respuestas de ejecuciones previas, no una suite automatizada.

## Snapshot del árbol de trabajo auditado

La inspección se realizó el 27 de noviembre de 2026 en `feature/content-api`. Ya había cambios fuera de esta tarea documental: modificaciones en `getUserStatistics`, `queryQuestions`, los diez handlers HTTP, y Terraform DEV (`api.tf`, `attempts_iam.tf`, `lambda.tf`, `variables.tf`); dos archivos de contenido estaban marcados como eliminados en el índice de Git, y `backend/src/shared/` era un directorio no versionado. Esta tarea no modifica ni interpreta esos cambios como parte del entregable.

El estado de Git por sí solo no determina qué revisión está desplegada en AWS. La correlación entre el código de este árbol, los artefactos desplegados y las pruebas manuales reportadas no pudo verificarse desde el repositorio. Antes de una publicación futura debe reconciliarse el commit/artefacto objetivo con esta evidencia.

## Validación manual reportada en AWS DEV

Se reportó la siguiente validación de comportamiento:

- Catálogo activo `1.0.0`, con 520 preguntas publicadas distribuidas en ocho exámenes de 65 preguntas.
- Consultas del catálogo, filtros, páginas, recuperación de preguntas e inicio de intentos de examen/práctica.
- Persistencia y edición de respuestas; respuestas inválidas/duplicadas rechazadas; marcado para revisión.
- Finalización y cálculo server-side del score; lectura de resultado, historial y estadísticas generales/detalladas.
- Aislamiento probado con dos usuarios autenticados; operaciones sobre intentos ajenos y tokens de paginación ajenos rechazados.
- Conflictos durante guardado/finalización probados; doble finalización observada como una respuesta HTTP 200 y otra HTTP 409.
- CORS desde `localhost:4200`, preflight autorizado/no autorizado y nueve casos de regresión HTTP reportados como superados.
- Prueba experimental de visibilidad con borrador, versión inactiva y versión publicada; reportada exclusión de draft/inactiva mediante GSI1.
- Tres registros temporales retirados y verificación reportada de 520 registros originales y cero temporales.

Estas declaraciones son evidencia manual reportada por el equipo, no pruebas repetidas en este trabajo ni certificación de producción.

## Observaciones de Lambda reportadas

Para `create-attempt` se reportó el cambio de 128 MB a 256 MB, una duración máxima anterior observada de 3402.86 ms, una ejecución posterior de 1676.31 ms y memoria máxima observada de 115 MB. Son observaciones individuales, no benchmarks sostenidos, y no demuestran latencia/escala bajo carga.

## Evidencia local inspeccionable

`tests/api/responses/` contiene snapshots JSON y headers de solicitudes de catálogo, creación, lectura, actualización, finalización, resultados, estadísticas, paginación, errores, ownership y concurrencia. `catalog-qa/` contiene fixtures DynamoDB serializados en formato AttributeValue. Los nombres y contenidos corroboran escenarios, pero no hay runner local que ejecute esos casos contra handlers o AWS.

El paquete `backend` declara `npm test` como `vitest run`, pero no declara Vitest como dependencia y no contiene specs de backend. En la última comprobación de este entorno el comando falló con `vitest` no reconocido. Esto es distinto de los resultados manuales DEV anteriores.

## Revisión estática

El código actual evidencia, por inspección, JWT authorizer configurado por ruta, lectura de `sub`, checks de ownership, `TransactWrite` al guardar una respuesta, `answerRevision` condicional al completar, acceso a pregunta por `catalogVersion`, filtros de publicación/versionado y helper HTTP JSON centralizado. Esta revisión no sustituye pruebas de runtime.

## Discrepancias y límites

- El README previo y auditorías históricas del frontend describen una fase sin backend. Esos documentos reflejan snapshots anteriores; la infraestructura/backend actual es posterior y el frontend aún no está integrado completamente.
- Hay artefactos API locales, pero no scripts/harness de pruebas de integración ni tests automáticos de Lambdas.
- No se afirma autorización para producción, certificación, prueba de carga ni despliegue ejecutado en esta tarea.
