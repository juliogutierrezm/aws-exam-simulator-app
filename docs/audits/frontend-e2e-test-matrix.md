# Matriz de auditoría E2E — CloudCase Hub DEV

Fecha: 2026-12-01 America/Mexico_City (2026-12-02 UTC). Cuentas identificadas como A y B en el informe.

Los estados describen el alcance concreto de cada fila. PASS está limitado a la evidencia indicada; las suites con mocks no sustituyen ejecución real DEV. Ejecutadas = PASS + FAIL; BLOCKED no se cuenta como ejecución completada.

PASS: 114 · NOT_TESTED: 19 · FAIL: 5 · BLOCKED: 3

| ID | Fase | Prueba | Estado | Evidencia / límite |
|---|---|---|---|---|
| P00-01 | Preparación | Estado Git y arquitectura | PASS | Árbol limpio al inicio; documentación contrastada con código. |
| P00-02 | Preparación | Servidor Angular DEV | PASS | npm start; compilación exitosa fuera del sandbox; localhost:4200. |
| P00-03 | Preparación | Chrome DevTools MCP y sesión aislada | PASS | Login realizado en navegador controlado. |
| P00-04 | Preparación | Baseline de ambas cuentas | PASS | A: 5 completados, 0 activos; B: 0/0. |
| P01-01 | Autenticación | Login válido cuenta A | PASS | Cognito 200 y Home autenticado. |
| P01-02 | Autenticación | Credenciales incorrectas | PASS | Un intento; Cognito 400 NotAuthorizedException; mensaje visible. |
| P01-03 | Autenticación | Restaurar sesión al recargar | PASS | Recargas de práctica, examen y resultados sin login adicional. |
| P01-04 | Autenticación | Ruta protegida sin sesión | PASS | Home inicial redirige a /login?returnUrl=%2F. |
| P01-05 | Autenticación | Cerrar sesión | PASS | A cerró sesión y se mostró login. |
| P01-06 | Autenticación | Cambiar usuario y limpiar vista | PASS | B mostró baseline cero sin datos de A. |
| P01-07 | Autenticación | Renovación real por expiración | NOT_TESTED | Suite unitaria cubre 401, pero no se forzó expiración Cognito real. |
| P02-01 | Home y navegación | Carga Home A y B | PASS | Resumen real distinto para cada cuenta. |
| P02-02 | Home y navegación | Etiqueta preguntas respondidas | FAIL | F-01: B muestra 3 aunque respondió 2; A mostraba 143 con solo 9 respondidas. |
| P02-03 | Home y navegación | Estadísticas remotas | PASS | GET /users/me/statistics 200; valores contrastados. |
| P02-04 | Home y navegación | Historial remoto | PASS | GET /users/me/attempts?status=COMPLETED&limit=20 200. |
| P02-05 | Home y navegación | Intento activo visible | PASS | Examen B mostrado en Home; luego desaparece al cancelar. |
| P02-06 | Home y navegación | Navegación Practice/Exam/Review | PASS | Rutas y enlaces utilizados. |
| P02-07 | Home y navegación | Services y todos sus enlaces | NOT_TESTED | Enlaces inspeccionados; página Services no recorrida. |
| P02-08 | Home y navegación | Estado vacío | PASS | B inicial: cero completados, precisión —. |
| P02-09 | Home y navegación | Estado de carga | PASS | Recuperando intento y Cargando resultados observados. |
| P02-10 | Home y navegación | Errores recuperables | PASS | Disponibilidad offline y resultado ajeno 403 muestran mensaje. |
| P03-01 | Disponibilidad y filtros | Todos los servicios y dominios | PASS | 520 = 434/71/15; req98/742. |
| P03-02 | Disponibilidad y filtros | S3 | PASS | 152 = 128/23/1; req100/755. |
| P03-03 | Disponibilidad y filtros | EC2 | PASS | 195 = 159/29/7; req752. |
| P03-04 | Disponibilidad y filtros | CloudWatch | PASS | 18 = 15/2/1; req758. |
| P03-05 | Disponibilidad y filtros | Dominio alto rendimiento | PASS | 159 = 139/18/2; req744. |
| P03-06 | Disponibilidad y filtros | Dominio resiliencia | PASS | 142 = 117/21/4; req746. |
| P03-07 | Disponibilidad y filtros | Dominio seguridad | PASS | 144 = 115/22/7; req748. |
| P03-08 | Disponibilidad y filtros | Dominio costos | PASS | 75 = 63/10/2; req750. |
| P03-09 | Disponibilidad y filtros | Selección única: conteo | PASS | 434 catálogo completo; 128 S3. |
| P03-10 | Disponibilidad y filtros | Selección múltiple de dos | PASS | 71 catálogo; 23 S3; práctica creada con selectCount=2. |
| P03-11 | Disponibilidad y filtros | Selección múltiple de tres | PASS | 15 catálogo; 1 S3; práctica creada con selectCount=3. |
| P03-12 | Disponibilidad y filtros | Servicio + dominio | PASS | S3/alto rendimiento: 49 = 46/3/0; req761. |
| P03-13 | Disponibilidad y filtros | Combinación cero | PASS | EKS/alto rendimiento: 0; inputs y comienzo deshabilitados; req763. |
| P03-14 | Disponibilidad y filtros | Tipo sin disponibilidad deshabilitado | PASS | Múltiple (3) en S3/alto rendimiento no cambia tipo activo. |
| P03-15 | Disponibilidad y filtros | Cambios rápidos de filtros | PASS | S3→EC2→VPC→S3 terminó en S3/152; no prueba orden HTTP adversarial. |
| P03-16 | Disponibilidad y filtros | Respuestas tardías con orden forzado | NOT_TESTED | No se invirtió artificialmente el orden de respuestas HTTP. |
| P03-17 | Disponibilidad y filtros | Disponibilidad coincide con endpoint | PASS | Bodies req98/100 coinciden con UI; llamadas restantes 200. |
| P03-18 | Disponibilidad y filtros | Error distinto de cero | PASS | Offline: mensaje de error y Reintentar; recuperación Lambda=56. |
| P04-01 | Cantidad | Sincronización inicial slider/campo | FAIL | F-02: campo 10, range 1; reproducido en dos cuentas. |
| P04-02 | Cantidad | Mover slider | PASS | Input range=7 actualiza campo y resumen a 7. |
| P04-03 | Cantidad | Cantidad arbitraria | PASS | Campo=17 actualiza slider/resumen a 17. |
| P04-04 | Cantidad | Cantidad rápida | PASS | Botones 5 y 20 sincronizan ambos controles. |
| P04-05 | Cantidad | Máximo | PASS | S3 Todas → 100. |
| P04-06 | Cantidad | Mínimo | PASS | 0 y -1 se ajustan a 1. |
| P04-07 | Cantidad | Límite 100 | PASS | 101 se ajusta a 100. |
| P04-08 | Cantidad | Decimales y vacío | PASS | 2.5→2; vacío→1. |
| P04-09 | Cantidad | Reducir disponibilidad | PASS | S3 múltiple3 ajusta 10→1. |
| P04-10 | Cantidad | Una sola pregunta | PASS | max=1 en ambos controles; creación de 1 pregunta. |
| P04-11 | Cantidad | Cero preguntas | PASS | Número vacío y deshabilitado; comienzo bloqueado. |
| P04-12 | Cantidad | Resumen de configuración | PASS | S3/tipo/cantidad visibles y enviados al crear. |
| P05-01 | Creación | Práctica exacta de una pregunta | PASS | A, req103, S3 selectCount3. |
| P05-02 | Creación | Práctica exacta de tres preguntas | PASS | B, req770, S3 selectCount2. |
| P05-03 | Creación | Examen completo | PASS | B, req346, saa-e08, 65 IDs. |
| P05-04 | Creación | Ocho exámenes completos | NOT_TESTED | Solo examen 8 creado; ocho opciones visibles. |
| P05-05 | Creación | Sin duplicados en examen | PASS | 65 IDs; Set size=65. |
| P05-06 | Creación | Sin duplicados y filtros práctica | PASS | A: único ID; B: tres preguntas distintas S3, selectCount2. |
| P05-07 | Creación | Bloqueo con intento activo | PASS | Practice con examen activo muestra Reanudar/Descartar y comienzo disabled. |
| P05-08 | Creación | Doble clic | PASS | Dos clicks DOM en mismo turno; solo POST req770, 201. |
| P05-09 | Creación | Error de comunicación al crear | NOT_TESTED | No se interrumpió POST /attempts. |
| P05-10 | Creación | Cantidad superior a disponibilidad: servidor | NOT_TESTED | UI bloquea/ajusta; no se envió petición inválida artificial. |
| P06-01 | Sesión y persistencia | Respuesta única y cambio | PASS | Examen B: A→B; B restaurada tras recarga. |
| P06-02 | Sesión y persistencia | Respuesta múltiple | PASS | A: A/D/E; B: selección parcial y doble. |
| P06-03 | Sesión y persistencia | Eliminar selección | PASS | Examen B alternó B vacía y nuevamente B. |
| P06-04 | Sesión y persistencia | Límite de tres selecciones | PASS | A/D/E; cuarta B no se selecciona. |
| P06-05 | Sesión y persistencia | Límite de dos selecciones | NOT_TESTED | Se seleccionaron dos; no se intentó una tercera. |
| P06-06 | Sesión y persistencia | Marcar para revisión | PASS | Examen B: marca true restaurada tras recarga. |
| P06-07 | Sesión y persistencia | Desmarcar | NOT_TESTED | No se probó quitar marca. |
| P06-08 | Sesión y persistencia | Siguiente | PASS | Examen 1→2; práctica B 1→2→3. |
| P06-09 | Sesión y persistencia | Anterior | NOT_TESTED | Botón visible pero no pulsado. |
| P06-10 | Sesión y persistencia | Panel de preguntas | PASS | Examen B: volver a pregunta 1. |
| P06-11 | Sesión y persistencia | Contadores | PASS | Examen 1 respondida/64 pendientes; práctica final 1 omitida. |
| P06-12 | Sesión y persistencia | Temporizador y recarga | PASS | 130 min; 02:09:58→02:09:25 tras recarga. |
| P06-13 | Sesión y persistencia | Guardar cambios rápidos | PASS | Examen B conserva última B y marca. |
| P06-14 | Sesión y persistencia | Recargar respuestas | PASS | A A/D/E; B B+marca. |
| P06-15 | Sesión y persistencia | Salir a Home y reanudar | PASS | Salir/conservar; Home y Practice muestran activo; Reanudar vuelve a mismo ID. |
| P06-16 | Sesión y persistencia | Sin claves en preguntas activas | PASS | Body completo de práctica A sin correctAnswers/feedback. |
| P06-17 | Sesión y persistencia | Sin feedback en UI activa | FAIL | F-03: debate mock con respuesta oficial de otro escenario tras guardar. |
| P06-18 | Sesión y persistencia | Errores de guardado y reintento | NOT_TESTED | No se interrumpieron PUT. |
| P07-01 | Cancelación | Desde Home: abrir y cerrar diálogo | PASS | Abrir Descartar y pulsar Cancelar conserva examen. |
| P07-02 | Cancelación | Desde Home: confirmar | NOT_TESTED | Solo se cerró el diálogo sin confirmar. |
| P07-03 | Cancelación | Desde configuración práctica | NOT_TESTED | Controles visibles; no se confirmó cancelación aquí. |
| P07-04 | Cancelación | Desde configuración examen | NOT_TESTED | No se ejecutó cancelación desde configuración. |
| P07-05 | Cancelación | Desde sesión con respuesta guardada | PASS | Examen B, req586, CANCELLED y cancelledAt. |
| P07-06 | Cancelación | Estado y fecha persistidos | PASS | GET posterior 200 confirma CANCELLED y misma fecha. |
| P07-07 | Cancelación | No puede reanudarse | PASS | URL de sesión cancelada termina en Home. |
| P07-08 | Cancelación | Desaparece de activos | PASS | Home B sin activo después de cancelar; GET activos 200. |
| P07-09 | Cancelación | No afecta estadísticas | PASS | GET estadísticas B volvió a totalAttempts=0. |
| P07-10 | Cancelación | Crear después de cancelar | PASS | Práctica B creada y completada después. |
| P07-11 | Cancelación | Cancelación con error de guardado | NOT_TESTED | No se simuló. |
| P08-01 | Finalización y revisión | Confirmación previa | PASS | Diálogo y aviso de preguntas omitidas. |
| P08-02 | Finalización y revisión | Respuesta totalmente correcta múltiple | PASS | A A/D/E; backend score100, correct1. |
| P08-03 | Finalización y revisión | Respuesta parcialmente correcta múltiple | PASS | B primera selecciona B de B/D; incorrecta, sin crédito parcial. |
| P08-04 | Finalización y revisión | Respuesta incorrecta | PASS | B segunda B/D, clave A/C; incorrecta. |
| P08-05 | Finalización y revisión | Pregunta omitida | PASS | B tercera vacía; unanswered1. |
| P08-06 | Finalización y revisión | Resultado backend y contadores | PASS | A 1/0/0, 100%; B 0/2/1, 0%. |
| P08-07 | Finalización y revisión | Duración resultados | PASS | A 58s y B 30s coinciden con backend. |
| P08-08 | Finalización y revisión | Duración historial/revisión | FAIL | F-04: 58s/30s se muestran 0 min. |
| P08-09 | Finalización y revisión | Revisión y explicaciones | PASS | B muestra claves B/D, A/C, B/C y feedback tras completar. |
| P08-10 | Finalización y revisión | Filtro incluir sin responder | PASS | B cambia de 3 a 2 preguntas al desmarcar. |
| P08-11 | Finalización y revisión | Revisión sin errores | PASS | A 100% muestra estado sin preguntas para revisar. |
| P08-12 | Finalización y revisión | Resultado tras recarga | PASS | B conserva 0/2/1, 30s, mismo ID. |
| P08-13 | Finalización y revisión | Modificar completado desde UI | NOT_TESTED | No se reabrió la sesión completada para intentar edición. |
| P08-14 | Finalización y revisión | PUT o complete sobre completado | NOT_TESTED | No se enviaron mutaciones artificiales. |
| P08-15 | Finalización y revisión | No duplicación de resultado | PASS | B historial/estadísticas = 1 completado tras recargas. |
| P09-01 | Historial y estadísticas | Nuevo completado en historial | PASS | A revisión propia; B GET completed req866 y un completado. |
| P09-02 | Historial y estadísticas | Cancelados fuera del historial | PASS | B un completado, examen cancelado ausente. |
| P09-03 | Historial y estadísticas | Actualización estadísticas | PASS | B total3/correct0/incorrect2/unanswered1, completed1. |
| P09-04 | Historial y estadísticas | Precisión global | PASS | B 0/3=0%; A baseline4/143=2.8%. |
| P09-05 | Historial y estadísticas | Rendimiento por dominio | PASS | B alto rendimiento 2 incorrectas; seguridad 1 omitida. |
| P09-06 | Historial y estadísticas | Rendimiento por servicio | PASS | B S3 total3/answered2; EMR/Glue/CloudFront según preguntas. |
| P09-07 | Historial y estadísticas | Tendencia | PASS | Baseline A tiene 5 puntos; B tiene un completado en respuesta. |
| P09-08 | Historial y estadísticas | Cobertura y semántica estadísticas | PASS | Summary A classified78 vs accuracy143; performance143; no asumir coberturas iguales. |
| P09-09 | Historial y estadísticas | Paginación E2E | NOT_TESTED | Cuentas con menos de 20 completados; tests backend de paginación sí ejecutados. |
| P09-10 | Historial y estadísticas | Truncamiento mayor de 20 | NOT_TESTED | No se generaron intentos masivos. |
| P10-01 | Seguridad | Aislamiento de datos visibles | PASS | B no muestra intentos A; baseline independiente. |
| P10-02 | Seguridad | Resultado ajeno por URL | PASS | B resultado A: req277 HTTP403. |
| P10-03 | Seguridad | Estado ajeno por ID | PASS | GET estado A desde B 403, 348ms. |
| P10-04 | Seguridad | Preguntas ajenas por ID | PASS | GET preguntas A desde B 403, 324ms. |
| P10-05 | Seguridad | Catálogo sanitizado | PASS | GET /questions?limit=1: 200; sin claves/feedback. |
| P10-06 | Seguridad | Banco privado en public | PASS | Inventario y búsqueda sin claves; questions.json ausente. |
| P10-07 | Seguridad | Banco privado en artefactos existentes | PASS | data compilado sin banco; coincidencias JS son lógica legacy/modelos, no dataset privado identificado. |
| P10-08 | Seguridad | Tokens limitados a API | PASS | Inspección interceptor y test existente de dominios externos/lookalike aprobado. |
| P10-09 | Seguridad | Rutas privadas sin sesión: todas | NOT_TESTED | Solo Home probado sin sesión; guards inspeccionados en las demás. |
| P11-01 | Responsive y visual | Revisión: 390×844 sin overflow | PASS | Viewport emulado exacto; scrollWidth390. |
| P11-02 | Responsive y visual | Revisión: 768×1024 sin overflow | PASS | Viewport768; scrollWidth753. |
| P11-03 | Responsive y visual | Revisión: 1280×800 sin overflow | PASS | Viewport1280; scrollWidth1265. |
| P11-04 | Responsive y visual | Revisión: 1440×900 sin overflow | PASS | Viewport1440; scrollWidth1425. |
| P11-05 | Responsive y visual | Home/examen/resultados móvil: DOM | PASS | 390×844 sin overflow en pantallas observadas. |
| P11-06 | Responsive y visual | Captura y revisión visual de todas las pantallas | BLOCKED | take_screenshot no terminó; canal DevTools posterior sin respuesta. |
| P11-07 | Responsive y visual | Tema claro/oscuro y contraste visual | BLOCKED | Botones visibles; no se completó inspección visual de ambos temas. |
| P11-08 | Responsive y visual | Sidebar, solapamientos y botones inaccesibles | BLOCKED | No certificar solo con ancho DOM; captura bloqueada. |
| P12-01 | HTTP y regresión | Rutas Angular integradas | PASS | Network registra GET/POST/PUT de los flujos; ApiService HttpClient inspeccionado. |
| P12-02 | HTTP y regresión | HTTP esperados y CORS | PASS | 200/201 normales; 400 login inválido, 403 ajeno y errores offline esperados. |
| P12-03 | HTTP y regresión | Tiempos de respuesta | PASS | Muestras registradas en informe; no son prueba de carga ni SLO. |
| P12-04 | HTTP y regresión | Errores inesperados de consola | PASS | En muestra normal solo NG0913; errores de red inducidos/403 distinguidos. |
| P12-05 | HTTP y regresión | Solicitudes duplicadas | PASS | Un POST en doble clic; lecturas de activos repetidas al configurar/crear son secuenciales. |
| P12-06 | HTTP y regresión | Contratos DTO | PASS | Muestras de creación/estado/preguntas/completar/resultado/estadísticas compatibles. |
| P12-07 | HTTP y regresión | Suite Angular existente | PASS | 121/121 ChromeHeadless; npm test, exit0. |
| P12-08 | HTTP y regresión | Suite backend existente | PASS | 19/19, 6 archivos Vitest; npm test, exit0. |
| P12-09 | HTTP y regresión | Documentación fiel a implementación | FAIL | F-05: arquitectura y handoff afirman que no existe integración Angular. |

