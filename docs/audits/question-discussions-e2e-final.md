# Auditoría E2E final — Question Discussions

- **Fecha:** 3 de diciembre de 2026 (America/Mexico_City)
- **Entorno:** backend AWS DEV desplegado manualmente; Angular local (`localhost:4200`) conectado a la API DEV.
- **Método:** Chrome DevTools MCP, dos sesiones aisladas de las cuentas DEV ya existentes. No se registran credenciales, tokens ni datos privados.
- **Resultado:** PASS con un defecto menor corregido localmente y un dato de prueba de historial que permanece por falta de operación de borrado de intentos.

## Resumen consolidado

Se completó la regresión E2E focalizada del foro, sin repetir la auditoría completa del backend ni crear registros de conversación legacy. Se validó publicación entre dos usuarios, persistencia, ownership, edición, borrado lógico, votos, idempotencia concurrente acotada, 409/429, renderizado de texto potencialmente hostil, montaje solo en revisión, carga agrupada/diferida y temas claro/oscuro con viewport móvil.

La edición local añadió sincronización inmediata de los contadores agregados del intento después de publicaciones y borrados locales. La suite Angular quedó en 131/131 y `npx ng build` terminó correctamente. El build mantiene warnings de budgets existentes y uno de 180 bytes sobre el presupuesto SCSS del componente del foro.

## Resultados E2E

| Área | Estado | Resultado observado |
|---|---|---|
| Acceso entre usuarios | PASS | A publicó un comentario; B lo leyó desde otro intento completado que contiene la misma pregunta y publicó respuestas. El alias es seudónimo. |
| `isOwner`/privacidad | PASS | Tras recargar, A recuperó Editar/Eliminar sobre su contenido activo. B vio el comentario ajeno sin controles; B sí vio controles en su respuesta propia. Las proyecciones revisadas no incluyeron subject, username, email ni campos de propietario privado. |
| Edición persistente | PASS | A editó su comentario después de recargar; el texto nuevo persistió. Una edición con `expectedVersion` obsoleto recibió HTTP 409 y no sobrescribió el texto actualizado. |
| Tombstones | PASS | A borró el comentario propio y B borró cinco respuestas propias mediante la API autenticada. El comentario quedó `DELETED`, texto/alias nulos e `isOwner=false`; los controles de edición/borrado no se ofrecen sobre contenido eliminado. |
| Votos y contadores | PASS | B votó y retiró su voto del comentario de A: contador 0→1→0. Cinco respuestas activas se reflejaron en el resumen tras recarga; la limpieza dejó el resumen de la pregunta en 0 comentarios/0 respuestas. |
| Reintento concurrente | PASS | Dos POST idénticos concurrentes sobre la misma respuesta devolvieron 201 con el mismo ID; quedó una sola respuesta para esa clave idempotente. |
| 429 / cooldown | PASS API; UI code path reviewed | Prueba controlada de dos publicaciones inmediatas: primera 201; segunda 429 con `retryAfterSeconds: 5`. La rama Angular lee este campo para mostrar cooldown; el 429 se provocó con una solicitud controlada desde la sesión del navegador, no mediante doble envío del formulario UI. No se pudo leer `Retry-After` desde JavaScript por exposición CORS. |
| HTML/XSS | PASS | Se publicó texto con etiquetas `img`/`script` y handler `onerror`. Angular lo mostró literal; DOM: cero nodos `img`/`script` derivados y marcador de ejecución XSS ausente. El comentario fue editado y luego eliminado. |
| Exclusividad de revisión | PASS | Resumen agrupado en la carga de revisión; comentarios se solicitaron al expandir el debate. El foro no apareció en la sesión activa ni en la vista de resultados y no se observó request de discusiones en esos estados. |
| Temas y móvil | PASS | Claro: fondo `rgb(249, 250, 251)`; oscuro: `rgb(7, 17, 31)` con texto claro. A 390×844 px el documento quedó en 390 px, sin desbordamiento horizontal. |
| Limpieza de participaciones | PASS | Todas las publicaciones creadas para la prueba E2E quedaron borradas lógicamente; los resúmenes activos terminaron en 0/0. No se tocaron tombstones previos. |

## Hallazgo y corrección

Durante la prueba, el contador agregado del intento permanecía obsoleto en la sesión del cliente después de una mutación local, aunque el contador del panel y la respuesta del servidor eran correctos; recargar reconciliaba el total. Se añadió un evento de delta del componente de discusión hacia la revisión para actualizar el agregado inmediatamente, sin consultas por pregunta ni cambios en la carga agrupada/diferida. Se cubrió con una prueba de componente y pasó la suite Angular.

## Verificación automatizada relacionada

| Verificación | Resultado |
|---|---|
| Suite Angular | PASS — 131/131 pruebas. |
| Angular build | PASS — `npx ng build`; warnings de budget inicial (674.49 kB frente a 500 kB), `quiz-session` SCSS (5.76/4 kB), `home` SCSS (4.49/4 kB) y `question-discussion` SCSS (4.18/4 kB). Sin errores. |
| Backend | PASS previamente documentado: 39/39, typecheck y build; no se repitió la auditoría completa del backend en esta etapa. |
| Terraform | Sin cambios de infraestructura en esta corrección E2E; no se ejecutó Terraform plan/apply. El plan de DEV de la validación local previa se documenta en el informe backend; este informe no lo presenta como un plan recién generado. |

## Limpieza y riesgos residuales

- Se añadió un intento de práctica completado de una pregunta en la cuenta A para disponer de una pregunta compartida real entre ambas cuentas. El backend no ofrece una operación para borrar intentos completados; el intento permanece en el historial de prueba. No se fabricaron registros legacy y no se modificó el motor de evaluación.
- Las participaciones E2E de prueba están tombstoneadas; permanecen como registros borrados por el diseño del foro. Los tombstones anteriores observados al inicio no se alteraron.
- El backend DEV fue desplegado manualmente por el usuario. El frontend observado fue el árbol local de esta rama, no un despliegue de frontend; no se realizó despliegue adicional. Producción no se sometió a E2E y conserva el feature flag apagado en su configuración.
- Los estados 409/429 se forzaron con solicitudes HTTP controladas dentro de cada sesión Chrome, no mediante conflicto/rechazo al enviar formularios Angular; se confirmó que el estado/timestamp del contenido quedó intacto y se revisó el manejador Angular existente. Un recorrido UI que fuerce concurrencia/conflicto y observe visualmente ambos mensajes queda como comprobación manual residual. `Retry-After` no está expuesto por CORS; el cooldown utiliza `retryAfterSeconds` en JSON.
- Los límites de paginación extensos y casos de datos de carga no se repitieron aquí; conservan la evidencia previa en los informes backend/matriz.

## Conclusión

La integración es apta para consolidación en `develop` desde el alcance de esta auditoría E2E. No se realizaron commits, pushes, merges, despliegues ni cambios de infraestructura. La auditoría E2E de producción/después de cualquier despliegue de frontend queda fuera de esta ejecución.
