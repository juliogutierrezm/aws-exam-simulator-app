# Matriz de pruebas — Question Discussions AWS DEV

- **Fecha:** 2 de diciembre de 2026 (America/Mexico_City)
- **Entorno:** AWS DEV, `us-east-1`
- **Ejecución inicial:** solo lectura y sin JWT; no se realizaron escrituras AWS.

Estados: **PASS** = comprobado dentro del alcance indicado; **FAIL** = fallo observado; **BLOCKED** = no ejecutable hasta disponer de una precondición segura; **NOT_TESTED** = fuera de lo observado o sin evidencia suficiente.

| ID | Caso | Estado | Resultado/evidencia |
|---|---|---|---|
| PRE-01 | Rama y cambios existentes identificados | PASS | Rama `feature/question-discussions`; existen cambios locales previos de implementación. Auditoría no modificó archivos funcionales. |
| PRE-02 | Autenticación segura de las dos cuentas | BLOCKED | No hay mecanismo seguro de ingreso de credenciales en este flujo. No se reutilizó el secreto pegado en conversación. |
| PRE-03 | Seleccionar intento completado y pregunta/version compartidos | BLOCKED | Depende de iniciar sesión y consultar historial/resultados con ambas cuentas. No se inventaron IDs ni se escribieron fixtures. |
| AUTH-01 | Sin JWT: todas las operaciones de discusiones | PASS | Las 13 operaciones respondieron `401` antes de invocar Lambda. |
| AUTH-02 | Usuario accede a su intento completado | BLOCKED | Requiere JWT y fixture real. |
| AUTH-03 | Intento de otro usuario | BLOCKED | Requiere sesiones de las dos cuentas. |
| AUTH-04 | Intento activo, cancelado o inexistente | BLOCKED | Requiere JWT; estados/respuestas de Lambda no observados. |
| AUTH-05 | Pregunta ajena al intento y versión incorrecta | BLOCKED | Requiere JWT y contexto real de catálogo. |
| AUTH-06 | Intento sin completar / cancelado | BLOCKED | Requiere JWT y datos de intento de usuario. |
| AUTH-07 | No suplantar identidad con body | BLOCKED | No se enviaron escrituras autenticadas. |
| AUTH-08 | Respuestas públicas no contienen sub, username, email ni datos privados | BLOCKED | Sin respuestas autenticadas que inspeccionar. |
| POST-01 | Consulta inicial/resumen y lectura compartida entre A y B | BLOCKED | No se seleccionó intento compartido. |
| POST-02 | Publicar comentario, alias seudónimo y estabilidad del alias | BLOCKED | Escrituras no ejecutadas. |
| POST-03 | Responder y leer respuestas | BLOCKED | Escrituras y sesión de segunda cuenta no ejecutadas. |
| POST-04 | Editar participaciones propias | BLOCKED | Requiere publicación autenticada. |
| POST-05 | Rechazar edición/eliminación ajena | BLOCKED | Requiere contenido de otro usuario. |
| POST-06 | Eliminar lógicamente padre/hijo; conservar tombstones/respuestas | BLOCKED | No se ejecutaron operaciones de escritura. |
| VOTE-01 | PUT/GET/DELETE de votos para comentario y respuesta | BLOCKED | Operaciones autenticadas no ejecutadas. |
| VOTE-02 | PUT repetido / DELETE repetido | BLOCKED | Idempotencia de producción no observada. |
| VOTE-03 | Solicitudes concurrentes acotadas y contadores consistentes | BLOCKED | No se generó carga ni solicitudes paralelas autenticadas. |
| VOTE-04 | Votar contenido eliminado | BLOCKED | Depende de crear y tombstonear contenido. |
| VAL-01 | Texto vacío, 2.000/2.001 caracteres y campos inválidos | BLOCKED | Validaciones runtime requieren invocar Lambda autenticada. |
| VAL-02 | HTML se representa como texto | BLOCKED | No hubo respuesta autenticada ni integración frontend. |
| VAL-03 | Rate limit de 5 s y repetición/idempotency key | BLOCKED | No se publicaron comentarios. |
| VAL-04 | Cursores inválidos y paginación con límites pequeños | BLOCKED | Lectura autenticada no ejecutada. |
| VAL-05 | Orden: comentarios nuevos primero; respuestas antiguas primero | BLOCKED | Sin conjunto de datos creado por API. |
| VAL-06 | Rechazar respuestas de nivel 2 | BLOCKED | No se publicó respuesta de prueba. |
| SUM-01 | Llamada agrupada al endpoint de summary | BLOCKED | No se llamó con JWT; no se midió el patrón BatchGet real. |
| SUM-02 | Preguntas sin conversación devuelven cero | BLOCKED | No hubo resumen autenticado. |
| SUM-03 | Contadores tras post/delete, ausencia de preguntas ajenas y aislamiento por versión | BLOCKED | No se escribieron datos ni se inspeccionó el contenido. |
| SUM-04 | Reintentos de claves BatchGet no procesadas | NOT_TESTED | Requiere respuesta real o prueba dirigida con mocks; no observada en esta auditoría AWS. |
| AWS-01 | DynamoDB ACTIVE; tabla separada y sin GSI | PASS | AWS CLI confirmó `ACTIVE`, clave PK/SK y 0 índices secundarios globales. |
| AWS-02 | Lambda activa, rol y variables de configuración | PASS | Lambda activa y actualización exitosa; variables esperadas presentes. No se exponen valores sensibles. |
| AWS-03 | Bundle local igual al desplegado | PASS | Hash calculado coincide con `CodeSha256`; se omiten valores. |
| AWS-04 | Rutas API detrás de JWT e integración única | PASS | 13 operaciones, `AuthorizationType=JWT`, integración a la Lambda esperada. |
| AWS-05 | CORS PATCH/DELETE | PASS | OPTIONS para ambos métodos: `204` y encabezados esperados. |
| AWS-06 | IAM de mínimo privilegio, sin Scan | PASS (estático) | Política restringida a operaciones concretas en tablas necesarias; no aparece `Scan`. No se comprobó el resultado de autorización transaccional en ejecución. |
| AWS-07 | Permiso `ConditionCheckItem` | PASS (revisión estática) | No se detectó miembro `ConditionCheck` separado en transacciones del código; miembros `Put`/`Update`/`Delete` utilizan permisos IAM subyacentes. Runtime no ejecutado. |
| AWS-08 | TTL `expiresAt` | PASS (configuración) | TTL habilitado. Atributos de ítems permanentes y expiración efectiva no inspeccionados. |
| AWS-09 | AccessDenied inesperado / errores transaccionales | NOT_TESTED | No hubo invocaciones Lambda autenticadas; grupo CloudWatch aún no existía. |
| AWS-10 | Latencias representativas y secretos en logs | NOT_TESTED | No había logs ni invocaciones representativas; solicitudes 401 se cortaron en API Gateway. |
| REG-01 | Suite automatizada backend | PASS | Vitest: 7 archivos, 29 pruebas aprobadas. |
| REG-02 | Backend typecheck y build | PASS | `npm run typecheck` y `npm run build` exitosos. |
| REG-03 | Suite Angular existente | PASS | 128/128 pruebas aprobadas; no se modificó el frontend. |
| REG-04 | API autenticada de disponibilidad | BLOCKED | Prueba manual requiere JWT; la suite automatizada no acredita invocación real DEV. |
| REG-05 | API autenticada de intentos/resultados/historial/estadísticas | BLOCKED | No se usaron credenciales; no se hicieron solicitudes autenticadas. |
| TF-01 | Terraform validate | PASS | Configuración válida. |
| TF-02 | Terraform plan no mutante | PASS (limitado) | `-refresh=false`: `No changes`; no se aplicó. Plan no prueba drift externo. |

## Evidencia HTTP sanitizada

- Todas las rutas del listado de 13 operaciones de la especificación respondieron `401` sin JWT.
- OPTIONS para `PATCH` y `DELETE` respondieron `204` con los encabezados CORS configurados.
- No se guardaron cuerpos completos, IDs, secretos ni headers de autenticación. Los estados anteriores son la evidencia conservada.

## Cierre de matriz

No se observó un **FAIL** funcional. La mayoría de los casos de comportamiento permanecen **BLOCKED**, no aprobados. La recomendación es mantener `questionDiscussions` deshabilitado y no iniciar la integración Angular hasta completar autenticación segura, flujos entre cuentas y verificación de persistencia/observabilidad en DEV.

## Continuación autenticada — actualización 2 dic 2026

Se conserva arriba la matriz de la primera ejecución; la tabla siguiente actualiza los casos pendientes sin repetir las verificaciones estáticas aprobadas.

| ID | Caso retomado | Estado actualizado | Evidencia |
|---|---|---|---|
| PRE-02 | Autenticación segura | PASS | Login manual, contextos Chrome A/B aislados; sesiones cerradas. Tokens no registrados. |
| PRE-03 | Intentos completados con pregunta/version compartidos | PASS | Se reutilizaron intentos existentes en ambas cuentas. |
| AUTH-02 | Usuario accede a su intento completado | PASS | Summary, preguntas y discusión devolvieron 200. |
| AUTH-03 | Intento ajeno | PASS | B consultando summary del intento A: 403; lectura del hilo compartido vía intento B: 200. |
| AUTH-04 | Intento inexistente | PASS | UUID válido inexistente: 404. |
| AUTH-05 | Pregunta no incluida / versión incorrecta | PASS | Ambas devolvieron 403. |
| AUTH-06 | Intento activo/cancelado | NOT_TESTED | Sin fixture reutilizable; no se crearon intentos adicionales. |
| AUTH-07 | Suplantación por body | PASS | Campos falsos de identidad ignorados, no reflejados ni usados. |
| AUTH-08 | Datos privados en respuestas públicas | PASS | Proyecciones GET/POST no contienen sub, username, email o token. |
| POST-01 | Summary agrupado y lectura compartida | PASS | Summary por intento y lectura entre usuarios 200. |
| POST-02 | Comentarios, alias y pregunta correcta | PASS | Creación 201; alias estable y distinto entre cuentas; una pregunta correcta también admitió discusión. |
| POST-03 | Respuestas | PASS | Crear/listar entre A/B devolvió 201/200. |
| POST-04 | Editar contenido propio | PASS | PATCH comentario/respuesta 200, incrementa versión. |
| POST-05 | Bloquear cambios ajenos y versiones obsoletas | PASS | PATCH/DELETE ajenos 403; expectedVersion obsoleta 409. |
| POST-06 | Tombstone y respuestas preservadas | PASS | DELETE repetido/concurrente 200; padre borrado conservó dos respuestas; contadores luego bajaron al borrarlas. |
| VOTE-01 | PUT/DELETE comentario y respuesta | PASS | Los cuatro métodos devolvieron 200 en ítems activos. |
| VOTE-02 | Idempotencia de votos | PASS | PUT y DELETE repetidos conservaron contadores 1/0; `hasVoted` true/false. |
| VOTE-03 | Votos concurrentes | PASS | Dos PUT concurrentes: ambos 200/contador 1; dos DELETE: ambos 200/contador 0. |
| VOTE-04 | Votar tombstone | PASS | Votar comentario y respuesta borrados devolvió 409. |
| VAL-01 | Vacío y límites 2.000/2.001 | PASS (parcial) | Vacío y 2.001: 400; 2.000: 200. Variantes adicionales de campos inválidos no probadas. |
| VAL-02 | HTML/renderizado seguro | NOT_TESTED (frontend) | API devolvió `<script>` como cadena JSON literal; elemento tombstoneado sin ejecución. No se probó el DOM. |
| VAL-03 | Rate limit e idempotencia POST | PASS con decisión pendiente | Post inmediato: 429, no crea recurso. Reintento igual: mismo ID/fecha. Reuso en otra pregunta: 409. Reuso de payload distinto en misma partición retorna original 201 sin segunda escritura; contrato no define ese conflicto. |
| VAL-04 | Cursores/tamaños | PASS | Cursor inválido y límites 0/51: 400; `limit=1` paginó y `limit=50` aceptó. |
| VAL-05 | Orden cronológico | PASS | Comentarios descendentes y respuestas ascendentes, validados en páginas sucesivas. |
| VAL-06 | Un nivel de respuestas | PASS | Intento de segundo nivel: 409 y contadores sin cambio. |
| SUM-01 | Recuperación agrupada | PASS | Un GET por intento devuelve contadores de todas sus preguntas. |
| SUM-02 | Preguntas sin conversación | PASS | Summary B devolvió cero para preguntas sin registros; resúmenes al final 0/0. |
| SUM-03 | Contadores/version/contexto | PASS | Summary correcto por intento/version; `GetItem` exacto confirmó contadores activos 0. |
| SUM-04 | `UnprocessedKeys` | NOT_TESTED | No inducido en DEV; permanece cubierto por mocks/unit tests. |
| AWS-07 | Permisos IAM para transacciones | PASS (runtime) | Escrituras transaccionales ejecutadas sin AccessDenied. |
| AWS-08 | TTL de ítems permanentes | PASS (muestra) | GetItem directo de meta, comentarios/respuestas tombstone: no `expiresAt`. |
| AWS-09 | Logs/errores/fuga | PASS | 327 eventos; cero errores, AccessDenied, errores transaccionales y coincidencias de secretos/datos privados; métrica Errors=0. |
| AWS-10 | Latencia | PASS (agregado) | 19 buckets/min: promedio 13,5–477,8 ms; máximo 807,8 ms; p95 máximo por bucket 800,5 ms. |
| AWS-11 | `Retry-After` desde browser | FAIL / decisión | 429 se produjo; fetch no expone Retry-After y no recibe `Access-Control-Expose-Headers`. La cabecera raw no se verificó. |
| REG-04 | Disponibilidad autenticada | PASS | 200, `{totalAvailable, bySelectCount}`. |
| REG-05 | Intento, preguntas, resultado, historial, estadísticas | PASS | Todos los endpoints autenticados consultados devolvieron 200. |
| REG-06 | Automatización previa | PASS | Backend 29/29, typecheck/build y Angular 128/128 ya aprobados; no hubo cambios de código. |
| TF-01/02 | Terraform | PASS (resultado anterior) | Validate correcto, plan anterior sin cambios; no se reejecutó ni aplicó. |

### Limpieza y trazabilidad

Los IDs de intentos, preguntas y participaciones están en la sección **Trazabilidad y limpieza** del informe. Todas las participaciones persistentes de prueba terminaron tombstoneadas por API; no hubo escrituras ni deletes directos de datos DynamoDB. Los resúmenes de A/B quedaron en cero.

### Cierre actualizado

El bloqueo operativo de credenciales quedó resuelto. Las operaciones principales en DEV pasan y no se observó fallo de ownership, contadores o persistencia. Quedan una decisión sobre exposición de `Retry-After`, una sobre reuso del mismo `requestId` con payload distinto, y los casos NOT_TESTED de intentos activos/cancelados, `UnprocessedKeys` inducido y rendering XSS. Mantener `questionDiscussions` deshabilitado y no iniciar Angular hasta revisión arquitectónica de esas decisiones.

### Regresión local Bloque A — 2 dic 2026

| Área | Estado local | Evidencia | Validación DEV pendiente |
|---|---|---|---|
| 429 | PASS | Handler spec verifica `retryAfterSeconds` en JSON y `Retry-After` en header; 429 conserva mensaje. | Repetir publicación inmediata en browser contra el bundle actualizado; confirmar JSON `retryAfterSeconds`. |
| Idempotencia igual | PASS | Retry devuelve el recurso existente y nueva escritura no ocurre. | Repetir POST idéntico y comprobar mismo ID/fecha/contador. |
| Idempotencia distinta | PASS | Diferente contenido normalizado, questionId, catalogVersion, tipo o padre devuelve 409. | Reutilizar requestId con payload alterado en la misma pregunta y entre contextos. |
| Registro legacy | PASS | Huella se reconstruye del recurso activo y se persiste mediante UpdateItem condicional; datos insuficientes/discrepancia resultan 409. | Solo si hay fixture legacy seguro disponible; no crear migración ni modificar datos directamente. |
| Intento no completado | PASS | Pruebas unitarias cubren `IN_PROGRESS` y `CANCELLED`, con rechazo previo a lecturas del foro. | Confirmación runtime pendiente si el entorno ofrece fixtures autorizados. |
| Automatización/backend | PASS | Vitest: 8 archivos, 37 pruebas; typecheck y build sin errores. | No aplica. |
| Infraestructura | PASS (plan) | `terraform validate`; plan refresh completo: 0 add, 1 update (`aws_lambda_function.discussions`), 0 destroy. | El desarrollador ejecuta el despliegue controlado; agente no aplicó Terraform. |

El resto de las filas históricas conservan su estado de la validación anterior. La regresión de los cambios locales en AWS DEV permanece **NOT_TESTED** hasta que el desarrollador despliegue el nuevo bundle. Angular y la activación de `questionDiscussions` continúan bloqueados por esa condición.

### Cierre Bloque A — regresión focalizada DEV (3 dic 2026)

| Caso | Resultado | Evidencia |
|---|---|---|
| SHA artefacto local/desplegado | PASS | SHA-256 base64 coincidió con `CodeSha256` reportado tras despliegue manual. |
| `IN_PROGRESS` | PASS | Summary y publicación rechazados con 409; intento de una pregunta creado y validado por API normal. |
| `CANCELLED` | PASS | Cancelación API 200; summary y publicación posteriores rechazados con 409. |
| Reintento equivalente | PASS | Mismo `requestId`/payload devolvió mismo recurso, ID y fecha. |
| Cambio de contenido | PASS | Reuso del requestId con texto distinto devolvió 409. |
| Cambio de tipo/contexto | PASS | Reuso como respuesta y desde otra pregunta devolvió 409. |
| Rate limit | PASS | 429 incluyó `retryAfterSeconds: 5`; publicación tras el intervalo devolvió 201. |
| Votos/contadores | PASS | Voto/desvoto de respuesta 200, contador 1→0; summary acabó 0/0. |
| Limpieza | PASS | Comentarios y respuesta temporales tombstoneados por las rutas DELETE autenticadas. |
| CloudWatch | PASS | Cero coincidencias de AccessDeniedException, TransactionCanceledException y ERROR en 30 min. |
| Concurrencia idéntica | PENDIENTE E2E | Trasladado a auditoría E2E; sin carga concurrente aislada adicional. |
| Legacy sin fingerprint | PENDIENTE E2E | No se encontró fixture adecuado; no se modificó DynamoDB directamente. |

Se cierra Bloque A con las dos comprobaciones pendientes como riesgos residuales de auditoría E2E. Se autoriza Bloque B; producción conserva `questionDiscussions=false`.

| Bloque B frontend | PASS | Angular: 129/129; build aprobado. Paneles contraídos, summary agrupado y comentarios/respuestas bajo demanda. Flag de producción permanece false. |

### Finalización local — 3 dic 2026

| ID | Caso | Estado | Resultado/evidencia |
|---|---|---|---|
| OWN-01 | `isOwner` para comentario propio/ajeno | PASS | Proyección compara sujeto autenticado; pruebas cubren true/false. |
| OWN-02 | `isOwner` para respuesta propia/ajena | PASS | Proyección de página de respuestas usa la misma identidad; pruebas cubren true/false. |
| OWN-03 | Privacidad y tombstones | PASS | Pruebas verifican que no se devuelve `authorSub` y que tombstones tienen `isOwner=false`, alias/texto nulos. |
| FE-01 | Acciones propias tras recargar | PASS | Angular utiliza `isOwner` del resultado API y exige `ACTIVE`; prueba de componente cubre propietario y tombstone. |
| FE-02 | Foro solo en revisión detallada | PASS | Retirado de ResultsComponent; panel se conserva en review. |
| REG-01 | Backend | PASS | 8 archivos, 39/39 pruebas. |
| REG-02 | Backend typecheck/build | PASS | `npm run typecheck` y `npm run build`. |
| REG-03 | Angular | PASS | 130/130 pruebas. |
| REG-04 | Angular build | PASS | `npx ng build`; warnings de budgets de bundle/SCSS, sin errores. |
| REG-05 | Diff whitespace | PASS | `git diff --check` sin errores. |
| TF-01 | Terraform validate | PASS | Configuración DEV válida. |
| TF-02 | Terraform plan | PASS | Refresh completo; 0 add, 1 change, 0 destroy (`aws_lambda_function.discussions`, update in-place). Guardado como `infra/terraform/environments/dev/question-discussions.tfplan`; no aplicado. |
| E2E-01 | Auditoría final tras despliegue | PENDIENTE | Se realizará después del despliegue manual; no hubo invocaciones de Lambda ni cambios en recursos AWS. Terraform plan sí leyó el estado remoto. |

El flag permanece habilitado en `environment.ts` para DEV y deshabilitado en `environment.prod.ts` para PROD. El plan es para revisión y despliegue manual; no se realizaron apply, commits, pushes ni merges.

### Auditoría E2E final post-despliegue — 3 dic 2026

La ejecución final autenticada se registra en [`question-discussions-e2e-final.md`](question-discussions-e2e-final.md). Esta sección actualiza las filas E2E antes marcadas pendientes; no reemplaza la evidencia histórica de las etapas anteriores.

| ID | Caso | Estado | Resultado/evidencia |
|---|---|---|---|
| E2E-01 | Comentarios/respuestas entre dos usuarios | PASS | A publicó y B respondió desde otra sesión aislada y un intento completado con pregunta común. |
| E2E-02 | Persistencia, edición y ownership | PASS | Recarga conservó `isOwner`; A editó su comentario. B no recibió controles de edición/borrado sobre el comentario ajeno. |
| E2E-03 | Tombstones y privacidad | PASS | Borrado autenticado; contenido/alias se nulifican, `isOwner=false`, sin campos de identidad privados ni controles en eliminados. |
| E2E-04 | Voto/contadores | PASS | Voto/desvoto 0→1→0; resumen final 0/0 después de limpiar. |
| E2E-05 | Idempotencia concurrente acotada | PASS | Dos POST idénticos concurrentes devolvieron el mismo recurso 201 una sola vez lógica. |
| E2E-06 | Conflicto y rate limit | PASS | `expectedVersion` obsoleto devolvió 409; publicación inmediata respondió 429 con `retryAfterSeconds:5`. |
| E2E-07 | XSS | PASS | Etiquetas potencialmente activas se renderizaron como texto; sin nodos ejecutables ni marcador disparado. |
| E2E-08 | Montaje exclusivo / carga | PASS | No se mostró ni consultó en sesión activa/resultados; summary agrupado y comentarios cargados al expandir. |
| E2E-09 | Tema y móvil | PASS | Tema claro/oscuro verificado; viewport 390 px sin overflow horizontal. |
| E2E-10 | Limpieza | PASS | Participaciones nuevas eliminadas lógicamente y resumen activo 0/0. Un intento completado de prueba queda en historial porque no hay endpoint de borrado. |
| REG-06 | Angular tras ajuste menor | PASS | 131/131; `npx ng build` sin errores, con budgets avisados en el informe E2E. |

Se detectó y corrigió localmente la actualización tardía del total agregado tras mutaciones: el hijo notifica deltas a la vista de revisión, sin fan-out ni nuevas lecturas por pregunta. El backend ya estaba desplegado según confirmación del usuario; no se hizo otro despliegue ni se ejecutó Terraform en esta etapa. Para el conjunto consolidado de hallazgos y riesgos, prevalece el informe E2E final.
