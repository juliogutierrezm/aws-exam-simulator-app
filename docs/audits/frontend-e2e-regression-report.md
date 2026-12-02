# Informe de corrección y regresión E2E — CloudCase Hub DEV

Fecha: 2026-12-01 America/Mexico_City (ejecución técnica 2026-12-02 UTC)  
Rama: `feature/frontend-api-integration`  
Referencia anterior a la auditoría: `c2caec5`  
Entorno: DEV exclusivamente

## Alcance y trazabilidad

Este informe complementa, sin reemplazar ni modificar retroactivamente, la auditoría inicial, sus hallazgos y su matriz. Los cinco estados `FAIL` originales permanecen registrados en esos documentos; aquí se documenta su corrección y repetición.

## Correcciones realizadas

| Hallazgo | Corrección | Estado de regresión |
|---|---|---|
| F-01 · Preguntas respondidas | Home dejó de presentar `totalQuestions` como respuestas. La etiqueta ahora dice “preguntas en intentos completados”, que representa la cobertura histórica disponible sin cambiar el backend. | **CERRADO / PASS**. Cuenta DEV: 3 preguntas en intentos completados; el intento conserva 2 incorrectas y 1 omitida. |
| F-02 · Slider inicial | El `range` usa un valor derivado que cambia de 1 al conteo real cuando llega la disponibilidad. Campo, slider y resumen se ajustan juntos al cargar y al reducir disponibilidad. | **CERRADO / PASS**. DOM real: número 10, `range.value=10`, resumen 10; prueba controlada adicional ajusta los tres a 1. |
| F-03 · Debate mock | `questionDiscussions` quedó deshabilitado en DEV. El componente, diseño, mock y feature flag permanecen en el código. | **CERRADO / PASS**. Un intento DEV guardó una respuesta y no renderizó debate ni respuesta ficticia. |
| F-04 · Duración | Home, resultados y revisión comparten un formateador basado en `durationSeconds`. Menos de un minuto muestra segundos; después usa minutos/segundos u horas/minutos. | **CERRADO / PASS**. El mismo intento muestra 30s en Home, historial, resultados y detalle de revisión. |
| F-05 · Documentación | Arquitectura e integración describen Angular conectado con AWS, Cognito, guard, interceptor JWT, once endpoints, persistencia, cancelación, disponibilidad, resultados, historial, estadísticas y retirada del banco privado. | **CERRADO / PASS**. Revisión estática contra código, configuración y Terraform DEV. |

## Archivos afectados

- `src/app/core/formatters/duration.ts` y `duration.spec.ts`: formato compartido y pruebas.
- `src/app/features/home/home.component.ts`, `.html` y `home-cancel.spec.ts`: semántica de estadísticas, duración y prueba DOM.
- `src/app/features/practice/practice.component.ts`, `.html` y `.spec.ts`: sincronización real del slider y pruebas DOM.
- `src/app/features/quiz-session/quiz-session.component.spec.ts`: ausencia del debate mock en un intento activo.
- `src/app/features/results/results.component.ts`: formato compartido.
- `src/app/features/review/review.component.ts` y `.spec.ts`: formato compartido y caso inferior a un minuto.
- `src/environments/environment.ts`: debate deshabilitado en DEV.
- `docs/architecture/system-architecture.md` y `docs/development/frontend-integration.md`: estado técnico vigente y limitaciones.

Los tres informes originales `frontend-e2e-audit.md`, `frontend-e2e-findings.md` y `frontend-e2e-test-matrix.md` se conservaron como evidencia inicial.

## Pruebas nuevas

- Valor real de `input[type=range]` después de cargar disponibilidad.
- Sincronización de slider, campo y resumen cuando un filtro reduce el máximo.
- Etiqueta fiel de `totalQuestions` y duración de 30 segundos en Home.
- No renderizado de `app-question-discussion` con la feature flag DEV deshabilitada.
- Formato de duración para segundos, minutos, horas, nulos y valores negativos.
- Duración de 30 segundos en el detalle de revisión.

## Regresión E2E real en DEV

La repetición se realizó mediante Chrome DevTools MCP sobre `http://localhost:4200` y la API DEV autenticada.

| Verificación | Resultado |
|---|---|
| Métrica de Home | PASS: 3 “preguntas en intentos completados”; ya no aparece “preguntas respondidas”. |
| Slider inicial | PASS: disponibilidad 520; campo 10, slider 10 y resumen 10. |
| Debate ficticio | PASS: respuesta persistida en un intento de una pregunta; no apareció debate. El intento se canceló después. |
| Duración | PASS: 30s en Home, historial, resultados y revisión. |
| Documentación | PASS: contenido contrastado con la implementación y las once rutas Terraform. |
| Services | PASS: carga del catálogo, búsqueda y enlaces a prácticas por servicio. |
| Temas | PASS: cambio visual efectivo entre fondo claro `rgb(249, 250, 251)` y oscuro `rgb(7, 17, 31)`. |
| Responsive | PASS: viewport emulado 390×844, ancho principal 375.2 px y sin overflow horizontal. La captura visual se completó correctamente. |
| Ruta privada | PASS: `/review` sin almacenamiento de sesión redirige a `/login?returnUrl=%2Freview`. |

## Ocho exámenes

Se usó una prueba controlada desde el navegador autenticado contra la API DEV. Para cada `saa-e01` a `saa-e08` se creó un intento, se consultaron sus preguntas y se canceló inmediatamente, sin responderlas.

- Los ocho `POST /attempts` respondieron 201.
- Las ocho consultas de preguntas respondieron 200.
- Cada examen asignó exactamente 65 preguntas y 65 IDs únicos.
- Todas las preguntas quedaron asociadas al `examId` solicitado.
- Las ocho cancelaciones respondieron 200.

## Evidencia automatizada controlada

Esta evidencia no se presenta como E2E real. La suite Angular cubre de forma determinista los escenarios difíciles de provocar en DEV:

- error al consultar activos y error de comunicación al crear;
- prevención de un segundo POST después de una creación incierta;
- respuestas rápidas serializadas y conservación de la última selección;
- descarte de disponibilidad HTTP tardía y reutilización de solicitudes idénticas en vuelo;
- espera de escrituras antes de cancelar;
- cancelación aunque falle un guardado en vuelo;
- reconciliación de cancelación incierta y protección contra respuestas tardías;
- bloqueo de finalización cuando existe un guardado fallido;
- cancelación desde Home, configuración y sesión;
- renovación única ante 401, refresh compartido y expiración cuando falla la renovación;
- aislamiento del almacenamiento local por usuario y restricción del token al host de API.

La suite backend cubre condiciones `IN_PROGRESS`, revisión de respuestas, conflictos de finalización/cancelación, protección de intentos cancelados, rechazo de cancelar completados y paginación a través de páginas DynamoDB. Estas pruebas sustituyen la generación masiva de intentos para concurrencia y paginación.

## Seguridad y artefactos

El build limpio terminó correctamente. La inspección de `public/` y `dist/aws-saa-app/` no encontró `questions.json`, archivos de banco o answer key, ni una frase exacta tomada del catálogo privado. Los únicos datos estáticos de runtime son manifest de iconos, catálogo agregado, conceptos, dominios y servicios. Una coincidencia de nombres como `generated_correct_answers` dentro de un bundle pertenece a lógica/modelos TypeScript legacy y no contiene el catálogo privado.

`environment.prod.ts` sigue apuntando a los identificadores y URL de DEV. Queda registrado como requisito pendiente antes de cualquier configuración o despliegue de producción.

## Resultados de suites y build

| Comando | Resultado |
|---|---|
| `npm test -- --progress=false` | **PASS: 128/128** pruebas Angular en ChromeHeadless. |
| `npm test` en `backend/` | **PASS: 19/19**, 6 archivos Vitest. |
| `npm run typecheck` en `backend/` | **PASS**. |
| `npm run build` | **PASS**; salida en `dist/aws-saa-app`. |
| `git diff --check` | **PASS**, sin errores. |

El build conserva advertencias no bloqueantes existentes: bundle inicial sobre presupuesto, dos hojas SCSS sobre presupuesto y ausencia del icono específico `amazon-quicksight` en el manifiesto. No se amplió la implementación para corregirlas porque quedan fuera de los cinco hallazgos aprobados.

## Verificaciones todavía pendientes

- Expiración real de una sesión Cognito por tiempo; la renovación está cubierta con HTTP controlado, no con espera E2E del vencimiento.
- Fallos de red reales durante `PUT` y `POST /attempts`; están cubiertos con pruebas controladas para evitar estados DEV ambiguos.
- Paginación y truncamiento E2E con más de 20 completados; se conserva como evidencia automatizada y no se generaron intentos masivos.
- Pruebas de carga, SLO y concurrencia real entre varios navegadores; las condiciones y reconciliación están cubiertas a nivel automatizado.

## Nuevos hallazgos

No se identificaron nuevos defectos funcionales P0–P2 dentro del alcance. Se registran como pendientes P3 ya visibles durante el build: presupuestos de bundles/SCSS y el icono específico de Amazon QuickSight no resuelto. La configuración de producción apuntando a DEV es una tarea obligatoria previa a producción, sin cambio en este trabajo DEV.

## Estado Git

El árbol contiene únicamente las correcciones, pruebas, documentación y los cuatro informes de auditoría sin seguimiento previo. No se realizaron commits, pushes, merges ni despliegues. `git diff --check` finalizó sin errores; las advertencias de conversión LF/CRLF de Git no representan errores de whitespace.
