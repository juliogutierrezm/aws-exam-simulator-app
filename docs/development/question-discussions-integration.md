# Question Discussions — integración frontend

**Estado:** Integración Bloque B completada localmente; suites/builds aprobados. Plan DEV preparado para despliegue manual; auditoría E2E posterior pendiente.  
**Rama:** `feature/question-discussions`  
**Feature flag:** `environment.ts` habilitado para DEV local; `environment.prod.ts` deshabilitado para PROD.

## Cierre de Bloque A

La regresión focalizada está documentada en `docs/audits/question-discussions-backend-validation.md` y `docs/audits/question-discussions-test-matrix.md`. Concurrencia de reintentos y compatibilidad legacy se trasladan a E2E del foro. No se despliega desde esta etapa.

## Alcance de integración

- Habilitar discusiones únicamente en la revisión detallada de intentos completados, incluidas preguntas correctas, incorrectas y omitidas.
- No montar ni solicitar discusiones durante sesiones activas de examen o práctica.
- Todas las conversaciones empiezan contraídas. El resumen agrupado de contadores puede cargarse al abrir la revisión; comentarios y respuestas se solicitan solo al expandir una pregunta o comentario, respectivamente. Evitar una solicitud por pregunta al cargar la revisión.
- Conservar la versión `catalogVersion` y `attemptId` de la revisión para cada operación. Enviar solo los contratos descritos en `docs/api/api-contract.md`; nunca incluir identidad del usuario en payloads.
- Renderizar alias y contenido como texto interpolado, no como HTML. No usar `innerHTML` para contenido de participantes.
- Respetar comentarios principales recientes primero, respuestas antiguas primero, páginas de hasta 50 elementos y cursors opacos.
- Usar `retryAfterSeconds` del cuerpo 429 para bloquear temporalmente nuevas publicaciones y mostrar una indicación comprensible. No depender de leer `Retry-After` desde JavaScript.
- Aplicar `expectedVersion` en edición; eliminar con los datos de localización y versión esperada requeridos por API; presentar conflictos 409 sin sobrescribir cambios concurrentes.
- Mantener tema claro/oscuro, responsive y controles existentes. Ningún cambio al motor de exámenes.

## Integración implementada

- El cliente API y los tipos cubren resumen agrupado, comentarios/respuestas, publicaciones, edición, eliminación y votos.
- El panel colapsable está únicamente en la revisión detallada de intentos completados; resultados y `quiz-session` no incluyen el panel ni solicitan su summary.
- La interfaz usa `isOwner` del servidor para controles de publicaciones propias persistentes tras recarga, y además exige estado `ACTIVE`.
- Estados loading/vacío/error/conflicto/rate limit, paginación bajo demanda y renderizado de texto se mantienen.

## Verificación frontend prevista

- Revisión inicial: no hay llamadas de discusión en una sesión activa ni N+1 al cargar resultados.
- Expandir pregunta: carga comentarios paginados; expandir comentario: carga respuestas paginadas.
- Interacciones de edición/eliminación/voto actualizan estado tras respuesta del servidor y respetan idempotencia y conflictos.
- Contenido como `<script>` se muestra como texto literal y nunca ejecuta.
- Verificar teclado, nombres accesibles de botones, estados de expansión, contraste y responsive en temas claro/oscuro.

La flag de desarrollo permite probar la integración en `environment.ts`; `environment.prod.ts` permanece en `false`. No se inicia el componente desde quiz-session.

## Estado de integración — Bloque A cerrado

Regresión focalizada DEV aprobada con riesgos residuales de reintento concurrente y registro legacy trasladados a la auditoría E2E. El backend desplegado no se modificó en esta etapa. Se inicia integración Angular únicamente en revisión de intentos completados. `environment.prod.ts` conserva `questionDiscussions: false`; el debate no se monta en sesiones activas.

La integración usa el summary agrupado y mantiene conversaciones contraídas. Las páginas de comentarios/respuestas son bajo demanda. No se solicitan conversaciones individualmente al abrir la revisión. La flag se habilita en DEV local; producción permanece apagada.

## Implementación Bloque B — 3 de diciembre de 2026

- Se añadió contrato TypeScript y métodos `ApiService` para resumen agrupado, páginas de comentarios/respuestas, publicaciones, edición, eliminación y votos.
- El panel Angular inicia contraído. Comentarios y respuestas se solicitan al expandir; no existe fan-out por pregunta al cargar revisión. Se integra exclusivamente en revisión para todas las preguntas del intento, incluidas correctas, incorrectas y omitidas; resultados no carga el foro.
- Se retiró el punto de montaje de `quiz-session`; no se hacen solicitudes de discusión durante exámenes ni prácticas activos.
- Composer aplica límite de 2.000 caracteres, UUID por solicitud/recurso y cooldown usando `retryAfterSeconds`. Conflictos 409 muestran un mensaje para volver a leer. Alias/contenido se renderizan con interpolación Angular como texto.
- Votos, edición y tombstones se conectan a las operaciones API. `isOwner` se proyecta desde la identidad JWT autenticada, sin exponer el identificador privado; Angular muestra edición/eliminación solo para contenido propio activo, incluso tras recargar.
- `environment.ts` activa el flag solo para desarrollo local; `environment.prod.ts` conserva `false`.
- Pruebas añadidas: carga diferida y controles de propiedad persistente/tombstones.
- Validación final: backend 39/39, Angular 130/130, backend typecheck/build, Angular build y Terraform validate aprobados. Angular build reporta warnings de budgets configurados.

### Riesgos para la siguiente iteración/E2E

1. La auditoría E2E posterior al despliegue debe cubrir concurrencia de reintentos idénticos, lazy upgrade de request legacy, XSS en DOM, navegación entre páginas y edición/borrado de otro usuario.
2. El plan Terraform DEV está guardado en `infra/terraform/environments/dev/question-discussions.tfplan`; propone actualizar in-place solo la Lambda `discussions` (0 add, 1 change, 0 destroy). No se aplicó.
3. No se activó el flag de producción ni se desplegó frontend.

## Cierre E2E final — 3 de diciembre de 2026

La prueba final post-despliegue del backend, con dos sesiones DEV y el frontend local, pasó los flujos entre usuarios, propiedad persistente, edición/borrado, controles ausentes en contenido ajeno/eliminado, votos, 409/429, XSS, visibilidad exclusiva en revisión y responsive claro/oscuro. Evidencia consolidada: [`../audits/question-discussions-e2e-final.md`](../audits/question-discussions-e2e-final.md).

Se corrigió en Angular la actualización inmediata de los contadores agregados después de acciones exitosas, usando deltas del componente local y conservando el summary agrupado/diferido. Suite Angular: 131/131; build exitoso con warnings de budget existentes/configurados. No se desplegó frontend ni se ejecutó Terraform en esta etapa. El flag DEV continúa true y PROD false.
