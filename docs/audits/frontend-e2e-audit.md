# Auditoría funcional E2E — CloudCase Hub DEV

## Resultado ejecutivo

Se completaron **119 verificaciones de la matriz: 114 PASS y 5 FAIL**. Quedaron **3 BLOCKED y 19 NOT_TESTED**, para un total de **141 casos inventariados**. Las suites existentes, contadas por separado, aprobaron **121 pruebas Angular y 19 backend**. No sumar los casos de la matriz y las suites como si fueran todos casos E2E independientes.

Hallazgos: **P0: 0; P1: 0; P2: 3; P3: 2**. No se detectaron fallos críticos en las muestras ejecutadas; esa observación no certifica ausencia de vulnerabilidades.

Los flujos representativos de autenticación, creación, persistencia, finalización, cancelación y aislamiento funcionaron en DEV. Se reprodujeron errores de semántica de estadísticas, sincronización inicial del slider, debate mock durante la sesión, duración en revisión y documentación desactualizada.

**Preparación para producción: no aprobada todavía.** Resolver los P2 y cerrar la cobertura visual y los escenarios pendientes antes de una decisión de salida. La configuración denominada production todavía apunta a recursos DEV y no fue objeto de un despliegue.

Entregables: [matriz](frontend-e2e-test-matrix.md) y [hallazgos reproducibles](frontend-e2e-findings.md).

## Alcance y método

- Fecha local: 1 de diciembre de 2026, America/Mexico_City; las respuestas HTTP fechadas 2 de diciembre corresponden a UTC.
- Aplicación local: http://localhost:4200; Angular en configuración development.
- Backend DEV: API Gateway en us-east-1, Cognito y persistencia remota mediante los flujos normales Angular.
- Navegador: Chrome 158 controlado por Chrome DevTools MCP; autenticación dentro de su propio contexto.
- Repositorio inicialmente sin cambios visibles. Se revisaron arquitectura, contrato API, rutas, interceptor, servicios y casos de uso.
- El servidor no estaba activo inicialmente. La ejecución dentro del sandbox falló por acceso denegado; al ejecutar fuera, la compilación terminó correctamente. El mecanismo createAndRunTask respondió «No invocation context»; se usó npm start.
- No se modificó código funcional, Terraform, cuentas ni registros de DynamoDB directamente. No hubo commits, pushes ni despliegues. No se habilitó el foro: el flag DEV ya estaba activo.
- Se efectuaron unas pocas lecturas explícitas desde DevTools para probar catálogo sanitizado y acceso ajeno. Son pruebas HTTP de lectura, diferenciadas de los flujos de creación/respuesta/completado/cancelación hechos mediante la aplicación.
- Los informes omiten credenciales, tokens y headers de autorización. No se guardaron dumps de autenticación ni HAR.
- No se ejecutaron pruebas de carga ni fuerza bruta. Solo hubo un intento de contraseña inválida.
- Esta auditoría no utilizó AWS CLI ni verificó DynamoDB/CloudWatch directamente; las persistencias se contrastaron mediante lecturas posteriores de la API.

## Baseline y efectos de las pruebas

A = primera cuenta DEV proporcionada; B = segunda cuenta DEV proporcionada.

| Cuenta | Estado inicial | Estado posterior observado |
|---|---|---|
| A | 5 completados, 0 activos; 143 preguntas, 4 correctas; precisión 2.8%; duración 408882s | Se añadió una práctica completada de una pregunta, 100%, 58s. No se volvió a capturar el agregado final de A. |
| B | 0 intentos/completados/activos; métricas nullable; sin historial | 1 práctica completada, 3 preguntas, 0 correctas, 2 incorrectas, 1 omitida, 0%, 30s; sin activos. |

En A, summary.classifiedQuestionCount=78 frente a accuracyQuestionCount=143 y performance.overall.totalQuestions=143. Se respetó la cobertura desigual de los registros históricos; no se atribuye esa diferencia al nuevo intento ni se exige que summary y performance siempre coincidan.

### Intentos creados exclusivamente para auditoría

| Cuenta | Intento | Configuración | Estado final observado |
|---|---|---|---|
| A | 9344a79e-43d7-4e0a-8520-044daad0fd10 | PRACTICE, S3, selectCount3, 1 pregunta | COMPLETED; score100, correct1; 58s |
| B | 9d697fff-925f-4aae-993b-b2d414376492 | EXAM, saa-e08, 65 preguntas | CANCELLED; cancelledAt 2026-12-02T03:29:26.311Z |
| B | 7e3ca0a0-eaef-419e-951b-e045797f6a47 | PRACTICE, S3, selectCount2, 3 preguntas | COMPLETED; score0, incorrect2, unanswered1; 30s |

No queda un intento de auditoría conocido en IN_PROGRESS: los dos de práctica están completados y el examen fue cancelado por la aplicación. No se cancelaron intentos preexistentes. Los resultados completados se conservaron, ya que eliminarlos no está autorizado.

## Resultados funcionales principales

- Login válido en ambas cuentas; login inválido rechazado; logout y restauración de sesión al recargar.
- Home sin sesión redirige al login. La segunda cuenta no hereda estadísticas ni intentos de la primera.
- Conteos de catálogo completo y S3 coinciden exactamente con la referencia proporcionada. Los conteos de los cuatro dominios suman 520.
- Combinación EKS/alto rendimiento: cero preguntas; inputs y comienzo deshabilitados. Error de red es un estado distinto de cero.
- Cantidad: entradas 17, 0, 101, -1, 2.5 y vacío; slider7, cantidades rápidas5/20 y máximo100. Se ajustan según disponibilidad, salvo la discrepancia inicial del slider documentada.
- Práctica de una pregunta con A/D/E completamente correctas: recarga conserva selección; backend evalúa 100%.
- Examen8: 65 IDs únicos, selección única cambiada rápidamente a B, marca persistida y contador1/64; temporizador de 130 min continúa tras recarga y salida.
- Con examen activo, crear práctica está bloqueado en la UI. Un doble clic de creación de la práctica B produjo un solo POST201.
- Cancelación desde sesión con respuestas guardadas: CANCELLED y fecha persistida; no reanuda por URL; desaparece de activos y no altera estadísticas de completados.
- Práctica B: respuesta parcial B para clave B/D, respuesta incorrecta B/D para clave A/C y última pregunta omitida. Backend y UI: 0/2/1, 0%.
- Revisión muestra claves y explicaciones después de completar. Desmarcar «Incluir sin responder» reduce3→2. La práctica A sin errores muestra estado vacío.
- Resultado B persiste al recargar. Estadísticas B y rendimiento por dominio/servicio coinciden con sus tres preguntas; coverage.analyzedAttempts=1, uniqueQuestions=3, truncated=false.
- Acceso desde B al estado, preguntas y resultado de A: 403. Catálogo muestreado con limit1 y preguntas activas de práctica A sin claves privadas.
- Inventario public/data y dist/.../data sin banco privado. Las referencias de nombres de campos en JS no se confundieron con un dataset expuesto.

## Endpoints y evidencia HTTP

Los reqid son referencias de la sesión DevTools de esta ejecución; no son identificadores persistentes de AWS. El informe guarda observaciones concretas para que sea reproducible sin conservar cabeceras sensibles.

| Método/ruta | Estado observado | Evidencia |
|---|---|---|
| Cognito POST | 200; 400 esperado | Login A/B y un login inválido; no conservar body de autenticación |
| GET /questions/availability | 200; fallo offline inducido | req98/100: 520 y152; req744–768: filtros; recuperación Lambda56 |
| GET /questions?certificationId=SAA-C03&limit=1 | 200 | Una pregunta pública sin correctAnswers/feedback |
| POST /attempts | 201 | req103,346,770; tamaños1,65,3 |
| GET /attempts/{id} | 200 propio; 403 ajeno | req107/350/774; CANCELLED leído posteriormente |
| GET /attempts/{id}/questions | 200 propio; 403 ajeno | req110/353/777; práctica A sanitizada |
| PUT /attempts/{id}/answers/{questionId} | 200 | Persistencia y cambios; req779/781/782 |
| POST /attempts/{id}/complete | 200 | req181/785, resultados100 y0 |
| POST /attempts/{id}/cancel | 200 | req586, CANCELLED con fecha |
| GET /attempts/{id}/result | 200 propio; 403 ajeno | req189/856/867; req277 ajeno |
| GET /users/me/attempts | 200 | Activos y completados; req84/197/209/866 |
| GET /users/me/statistics | 200 | req83/208/589/1004; baseline, cancelación, completado |

### Latencias de muestras

Tiempos observados en Resource Timing o medición fetch en navegador; incluyen componentes de red y no equivalen a duración Lambda. No son percentiles ni SLO y no se extrapolan a producción.

| Muestra | Milisegundos |
|---|---:|
| Práctica A: GET estado / preguntas | 179 / 246 |
| Práctica A: complete / result | 2029 / 1755 |
| Práctica B: GET preguntas | 1018 |
| Práctica B: PUT primera pregunta | 840 |
| Práctica B: PUT segunda pregunta (dos selecciones sucesivas) | 349 / 288 |
| Práctica B: complete / result | 813 / 954 |
| GET catálogo limit1 | 1705 |
| GET estado/preguntas ajenos (403) | 348 / 324 |
| GET estado cancelado propio | 337 |

No se observaron errores de CORS en los flujos normales ejecutados. Los GET de activos al entrar en configuración y antes de crear son lecturas separadas, no POST duplicados. No se realizó un inventario de latencias de cada request.

## Regresión existente

| Suite | Comando | Resultado |
|---|---|---|
| Frontend | npm test, raíz | 121/121, ChromeHeadless158, exit0 |
| Backend | npm test, backend | 19/19 en6 archivos, Vitest5.1.2, exit0 |

El primer intento Angular dentro del sandbox falló antes de ejecutar tests por acceso denegado; la repetición fuera del sandbox pasó. Los logs de mocks incluyen rechazos y errores intencionales; no son fallos de DEV.

La prueba existente del interceptor confirma que no adjunta autorización a hosts externos ni dominios similares. La renovación ante401 está cubierta por mocks; no se considera un E2E real de expiración.

## Responsive, consola y limitaciones

Se emularon los cuatro tamaños solicitados. En revisión, innerWidth/innerHeight fueron1440×900,1280×800,768×1024 y390×844; scrollWidth nunca superó el viewport. Home, examen y resultados también se observaron por DOM en390×844. Esto confirma ausencia de overflow horizontal en esas muestras; no certifica contraste, solapamientos, foco o legibilidad.

resize_page por sí solo no alcanzó390px (el navegador quedó en502px); se corrigió con emulate y se verificó innerWidth=390. No se reportó esa primera medición como móvil exacto.

La captura fullPage no terminó y una segunda captura JPEG de viewport tampoco respondió oportunamente. El canal DevTools se demoró durante estas operaciones. No se entrega evidencia visual no inspeccionada ni se aprueban temas, contraste o todas las pantallas solo a partir del DOM.

En la consola normal muestreada aparecieron advertencias NG0913 de imágenes de marca sobredimensionadas. Se distinguen de los HTTP403 esperados y del error offline inducido. No se realizó un perfil de rendimiento ni una auditoría completa de accesibilidad.

Pendientes explícitos: cancelación confirmada desde Home/configuración de práctica/configuración de examen, errores PUT y creación, orden HTTP tardío forzado, expiración real de sesión, límites de paginación/truncamiento, completar cada uno de los ocho exámenes y mutaciones sobre intentos ya completados. Consultar cada fila NOT_TESTED/BLOCKED de la matriz; no se les asigna aprobación implícita.

## Prioridad de corrección posterior

1. Corregir F-01/F-02/F-03 y repetir sus pasos E2E.
2. Completar las verificaciones visuales con captura operativa, temas y todos los tamaños.
3. Ejecutar los pendientes de errores, cancelación, estado completado y concurrencia con un número acotado de intentos.
4. Corregir F-04/F-05; revisar configuración y artefacto de producción en una etapa separada.

