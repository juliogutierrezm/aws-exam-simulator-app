# Deuda técnica del backend

Prioridad expresa urgencia e impacto práctico; no es una garantía de riesgo cuantificado. Los puntos derivan de inspección del repositorio y de límites del diseño actual.

| Prioridad | Área | Estado e impacto | Siguiente paso sugerido |
|---|---|---|---|
| Alta | Suite backend/Vitest | `npm test` está declarado, pero Vitest no figura en dependencias y no hay tests del backend; regresiones de handlers no se ejecutan localmente. | Elegir runner y añadir pruebas aisladas de handlers/application con AWS SDK mockeado. |
| Alta | Integración automatizada | Los snapshots HTTP en `tests/api/responses/` carecen de runner; validación DEV fue manual/reportada y no reproducible desde CI. | Automatizar casos de contrato, auth, ownership, concurrencia y paginación en un entorno aislado. |
| Alta | CORS de producción | Terraform solo permite `http://localhost:4200`; falta definir origins de despliegue real antes de conectar frontend productivo. | Añadir configuración por ambiente y validar preflight/origin permitidos. |
| Alta | Observabilidad de producción | Se configura logging básico de Lambda, pero no se encontraron alarmas, dashboards ni métricas de aplicación. | Definir SLIs, alarmas, retención y correlación de API/Lambda/DynamoDB antes de producción. |
| Alta | CI/CD | No se encontró pipeline de build, test, empaquetado o apply. | Añadir pipeline con validaciones, artefactos inmutables y aprobación separada para despliegue. |
| Media | Carga y escalabilidad | No hay mediciones bajo carga; una medición aislada de `create-attempt` no describe throughput/colas/throttling. | Probar concurrencia sostenida y límites de DynamoDB/Lambda/API con dataset representativo. |
| Media | `ScanCommand` de catálogo | Consultar sin `examId` escanea la tabla de contenido y pagina por límite de evaluación; el coste crece con el catálogo. | Diseñar índice/partición que cubra consultas transversales y medir antes de cambiar el modelo. |
| Media | Selector con borradores/versiones | Selección usa `queryQuestions` y ahora depende de filtros de status/versión activos; existe prueba experimental manual, no automatizada. | Convertir fixtures `catalog-qa` en regresiones repetibles para publicación, versión activa y selector. |
| Media | Token inválido de `/questions` | El decoder de token del catálogo usa JSON parse/Base64 sin validación/catch específica; un token malformado puede caer en el error 500 genérico. | Definir y probar un contrato de 400 sin alterar compatibilidad de tokens válidos. |
| Media | Estadísticas detalladas | Analiza hasta 20 intentos completados, pero la estadística general recorre todo el historial y puede leer detalles por intento. | Medir con historiales grandes; paginar, resumir o materializar agregados si los límites lo requieren. |
| Media | Consultas de historial | Filtros post-query, límite máximo de diez páginas por invocación y GSI eventualmente consistente pueden producir páginas vacías con `nextToken` o retraso de propagación. | Automatizar casos de token/página y evaluar índices/filtros eficientes sin asumir fuerte consistencia del GSI. |
| Media | Registros históricos incompletos | La aplicación usa fallbacks y nullables; sin una matriz automatizada, nuevas lecturas podrían asumir campos recientes en registros antiguos. | Crear fixtures de formas antiguas y tests de normalización por versión. |
| Baja | Contrato y ejemplos | No existía OpenAPI mantenido antes de esta consolidación; divergencias futuras entre docs, API Gateway y handlers son posibles. | Revisar OpenAPI junto con cada cambio de ruta o schema. |

No se documenta una solución como implementada; cada fila es trabajo futuro. La priorización debe revisarse antes de production launch.
