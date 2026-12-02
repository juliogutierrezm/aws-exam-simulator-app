# Hallazgos E2E — CloudCase Hub DEV

Fecha: 2026-12-01 America/Mexico_City. Solo auditoría; no se aplicaron correcciones.

## F-01 — P2 — Home cuenta omitidas como respondidas

- Módulo: resumen de actividad.
- Reproducción: entrar con A antes de la auditoría; observar 143 «preguntas respondidas». Con B completar la práctica de 3 preguntas contestando solo las dos primeras; volver a Home.
- Esperado: cantidad de preguntas realmente contestadas, con cobertura identificada si los registros históricos están incompletos.
- Observado: A muestra 143 pese a performance.overall.answered = 4 + 5 = 9. B muestra 3 pese a correctCount=0, incorrectCount=2, unansweredCount=1.
- Evidencia: snapshot Home A; estadísticas req83; Home B y estadísticas req1004. El caso B evita la ambigüedad de datos históricos: ambos agregados abarcan las mismas tres preguntas.
- Endpoint: GET /users/me/statistics.
- Causa confirmada: el template usa summary()?.totalQuestions para la etiqueta «preguntas respondidas».
- Archivo: [home.component.html](../../src/app/features/home/home.component.html), línea 16. Contrato: [getUserStatistics.ts](../../backend/src/application/attempts/getUserStatistics.ts).
- Recomendación: usar un contador de contestadas coherente con la cobertura elegida, o cambiar la etiqueta a «preguntas en intentos completados». Evitar sumar incorrectas y correctas de coberturas históricas diferentes sin indicar ese límite.

## F-02 — P2 — Slider inicial desincronizado

- Módulo: configuración de práctica.
- Reproducción: cargar /practice desde cero y esperar la disponibilidad. Leer el campo Cantidad, el resumen y el valor DOM/accesible del range.
- Esperado: ambos controles y resumen indican 10.
- Observado: campo=10, resumen=10 y range.value=1, min=1, max=100. Reproducido con las dos cuentas y en varias navegaciones completas. El árbol accesible también informa slider=1.
- Evidencia: snapshot de Practice con 520 disponibles; evaluación DOM inputs [{type:number,value:10},{type:range,value:1}]. No se obtuvo captura visual por bloqueo de take_screenshot.
- Endpoint: GET /questions/availability devuelve 520; el defecto está en representación local.
- Archivos: [practice.component.html](../../src/app/features/practice/practice.component.html), líneas 32–33; [practice.component.ts](../../src/app/features/practice/practice.component.ts), línea 48.
- Hecho: ambos controles declaran ngModel enlazado a count(). Después de cambiar campo/range o cantidades rápidas sí se sincronizan.
- Hipótesis: inicialización del range mientras su máximo cambia desde disponibilidad inicial; debe reproducirse con el ciclo real de render, no solo con pruebas del signal.
- Recomendación: asegurar que el valor nativo del range se reaplique cuando queda disponible el máximo y añadir una verificación de integración del DOM inicial.

## F-03 — P2 — Debate ficticio visible durante intentos activos

- Módulo: sesión práctica y examen.
- Reproducción: iniciar práctica S3, guardar una respuesta y esperar; también reproducido con la primera pregunta IAM del examen 8.
- Esperado: contenido de sesión sin respuestas oficiales, feedback ni foro habilitado en el alcance auditado.
- Observado: «Debate de la pregunta», «Vista previa», identidades y tres participaciones mock sobre Direct Connect/VPN; incluyen «La respuesta oficial indica Site-to-Site VPN» y comentario del equipo. Ese tema no corresponde a ninguna de las dos preguntas observadas.
- Evidencia: snapshots de práctica A saa-e07-q004 y examen B primera pregunta, después de guardar y después de recargar.
- Endpoint: PUT /attempts/{id}/answers/{questionId} devuelve 200; la aparición del debate es local. No se identificó filtración de la clave real de esas preguntas desde el endpoint.
- Causa confirmada: DEV tiene questionDiscussions=true; el template inserta app-question-discussion cuando saveStatus es saved.
- Archivos: [environment.ts](../../src/environments/environment.ts); [quiz-session.component.html](../../src/app/features/quiz-session/quiz-session.component.html), línea 38; [question-discussion.mock.ts](../../src/app/shared/components/question-discussion/question-discussion.mock.ts).
- Recomendación: deshabilitar la vista mock para el flujo de preparación auditado y revisar su ubicación antes de habilitar un foro real. La auditoría no cambió el flag. La configuración production ya lo declara false.

## F-04 — P3 — Historial pierde la duración de sesiones menores de un minuto

- Módulo: revisión/historial.
- Reproducción: completar práctica A en 58s o práctica B en 30s; abrir resultado y luego revisión.
- Esperado: mostrar duración que permita distinguir sesiones cortas y mantenga coherencia entre pantallas.
- Observado: resultados muestra 58s/30s; encabezado de revisión muestra 0 min para ambos.
- Evidencia: snapshots/texto de resultados A y revisión A, resultados B y revisión B; backend devuelve durationSeconds=58/30.
- Endpoint: GET /attempts/{id}/result.
- Causa confirmada: formatDuration de ReviewComponent descarta segundos mediante floor.
- Archivos: [review.component.ts](../../src/app/features/review/review.component.ts), línea 126; [results.component.ts](../../src/app/features/results/results.component.ts).
- Recomendación: compartir el formato de duración o mostrar segundos para duraciones inferiores a un minuto.

## F-05 — P3 — Arquitectura y handoff contradicen la integración actual

- Módulo: documentación técnica.
- Reproducción: leer las introducciones de arquitectura y frontend integration; contrastar con autenticación y tráfico reales.
- Esperado: distinguir estado actual, snapshots históricos y pendientes.
- Observado: ambos documentos afirman que Angular todavía no consume el backend/no hay cliente Cognito. Las secciones agregadas de disponibilidad sí describen integración actual, lo que vuelve el documento internamente contradictorio.
- Evidencia: login Cognito real; ApiService HttpClient; guard/interceptor; GET/POST/PUT reales durante la auditoría.
- Endpoints: todos los flujos auditados; no es un fallo HTTP.
- Causa: documentación desactualizada (hecho); no se establece quién ni cuándo introdujo la divergencia.
- Archivos: [system-architecture.md](../architecture/system-architecture.md); [frontend-integration.md](../development/frontend-integration.md).
- Recomendación: actualizar diagramas y estado de integración; mantener separados los límites todavía vigentes de timer/cobertura/infraestructura.

## Advertencias y límites que no son defectos confirmados

- NG0913 por imágenes de marca con dimensiones intrínsecas excesivas: advertencia de rendimiento, sin bloqueo funcional observado.
- Los HTTP 400 de login inválido, 403 de acceso ajeno y errores offline inducidos son esperados.
- A tiene summary.classifiedQuestionCount=78 y accuracyQuestionCount=143; performance analiza 143 preguntas. Esta diferencia de cobertura histórica no se clasifica como corrupción del backend.
- getUserStatistics recorre todo el historial; tendencia conserva hasta 50 entradas válidas; performance hasta 20 completados recientes. No se probaron límites con volúmenes superiores.
- No se encontró banco de preguntas en public/data ni dist/.../data. Hay referencias a nombres de campos privados en lógica/modelos JS existentes; eso por sí solo no demuestra que el banco esté publicado. El dist existente contiene lógica legacy y no fue reconstruido ni certificado como artefacto de despliegue.
- La captura visual se bloqueó y la llamada DevTools siguiente tampoco completó. Esto limita la auditoría, no prueba un defecto de la aplicación.

