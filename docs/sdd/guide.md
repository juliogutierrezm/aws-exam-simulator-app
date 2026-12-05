# CloudCase Hub — Guía práctica de Spec-Driven Development

**Versión:** 1.0 propuesta para adopción. El estándar se basa en Markdown, no requiere instalar GitHub Spec Kit ni configura automatizaciones. Los documentos normativos y plantillas están en inglés para mantener la continuidad con el estándar de origen; esta guía está en español.

## 1. Qué se utiliza

`AGENTS.md` es el punto de entrada; los archivos anidados precisan reglas por área. `docs/sdd/constitution.md` establece principios; `docs/sdd/workflow.md` define fases, aprobación, riesgo, modos y entrega. `docs/sdd/templates/` contiene los cuatro formatos reutilizables. La arquitectura y API existentes siguen siendo la referencia, no se reemplazan. `.github/pull_request_template.md` registra evidencia; no es un pipeline.

## 2. Ejecución cotidiana

1. Presenta el requerimiento o GitHub Issue con resultado esperado y restricciones.
2. Pide al agente inspeccionar y clasificar riesgo y modalidad. Para Simple basta una descripción y aceptación breve. Standard requiere spec, plan, tareas y aprobación; Critical exige dos decisiones registradas: alcance funcional y plan técnico.
3. Revisa requisitos y riesgos. La aprobación explícita de implementación habilita exclusivamente las tareas Delegated acordadas. Los cambios Guided y Manual los realizas tú, con apoyo del agente.
4. El agente ejecuta las tareas autorizadas, actualiza el progreso y prueba. Si hay un gate manual (por ejemplo, despliegue DEV), realiza tú la acción y comunica evidencia sin secretos.
5. Revisa el informe de validación, diferencias y riesgos. Registra excepciones si procede. Realiza commit/push/PR/merge de manera autorizada. No confundir merge con producción.

## 3. Ejemplos de instrucciones al agente

**Inicio:** «Lee AGENTS.md y el estándar SDD. Analiza este requerimiento, clasifica riesgo y modalidad, prepara los artefactos necesarios y detente en la aprobación correspondiente. No implementes todavía».

**Aprobación Critical funcional:** «Apruebo la especificación [referencia/revisión] y sus criterios de aceptación. Prepara el plan técnico y tareas; no implementes». Registra esta decisión en un Issue, PR apropiado o documento compartido aprobado.

**Aprobación técnica:** «Apruebo el plan [referencia/revisión] y sus controles. Ejecuta las tareas Delegated hasta el siguiente gate; deja los pasos Guided/Manual para mí». Registra la decisión en el mismo medio persistente.

**Reanudación:** «Retoma [work-id]. Lee los documentos aprobados, revisa Git status/diff y el checkpoint de tasks.md. Conserva cambios locales y continúa con la primera tarea autorizada pendiente. No replantees lo aprobado».

**Validación:** «Ejecuta las comprobaciones autorizadas de la especificación. Distingue local, DEV y PROD; informa PASS, FAIL o NOT VERIFIED y el siguiente gate. No despliegues».

## 4. Archivos de trabajo y GitHub

Usa `.sdd/<work-id>/` para borradores locales. Debe estar ignorada por Git. Conserva las decisiones y aprobaciones Critical de forma compartida antes de implementar. Para que otro agente pueda recuperar el contexto, guarda una referencia persistente al alcance aprobado y al checkpoint. Mantén especificaciones duraderas en `docs/specs/`, auditorías en `docs/audits/` y contratos en `docs/api/`. GitHub Issues y PR sirven para trazabilidad, no son requisitos de automatización.

Flujo vigente: `feature/*` → `develop` → promoción a `main` autorizada aparte. No hay obligación de crear una rama staging nueva. El desarrollador revisa y ejecuta Git; la fase DevOps podrá definir los ambientes y controles futuros.

## 5. Primer piloto propuesto (no autorizado por esta guía)

**CC-001 — Gestión de cuentas.** Critical / Delegated para código funcional. Alcance inicial a especificar: registro, confirmación de correo, reenvío de código, recuperación de contraseña y regresión de autenticación actual. Cualquier cambio de Cognito/Terraform/IAM o despliegue es una tarea Guided con autorización separada. Verificar la configuración vigente antes de diseñar la solución. No iniciar implementación con esta guía como si fuera una especificación aprobada.

## 6. Adopción y comprobación inicial

Antes de consolidar estos documentos, verifica que las rutas referenciadas existen, que los scripts y versiones coinciden con el checkout, que `.sdd/` está ignorada y que no se sobrescribió documentación previa. La adopción es documental: no necesita build ni despliegue de aplicación si no cambia código; las pruebas funcionales del piloto son posteriores. Ejecuta `git diff --check` y revisa también el diff staged. Registra discrepancias y ajusta solo documentación. Ninguna comprobación del repositorio o AWS se considera PASS por la existencia de esta guía.

## 7. Evaluación del piloto

Medir si las especificaciones son suficientes, si disminuyen las solicitudes de aprobación repetidas, si otro agente puede retomar tareas, si los criterios tienen evidencia y si se preservó el trabajo de aprendizaje. Ajustar el estándar con cambios versionados y aprobados, no introducir automatización por defecto.
