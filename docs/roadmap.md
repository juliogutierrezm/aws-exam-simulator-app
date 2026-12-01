# Roadmap

Secuencia acordada para el producto. Los hitos no implican que todos estén desplegados ni completados por esta tarea; el estado actual se distingue en la documentación enlazada.

1. **Arquitectura AWS y catálogo versionado** — base de recursos y catálogo versionado; revisar [arquitectura](architecture/system-architecture.md) y [modelo de datos](architecture/data-model.md).
2. **Motor de exámenes y prácticas** — ciclo de vida de intentos y respuestas server-side.
3. **Auditoría y validación del backend** — casos manuales/regresión y evidencia DEV en [informe](testing/backend-validation-report.md).
4. **Documentación y consolidación** — este handoff, contratos y límites actuales.
5. **Integración Angular** — Cognito + HTTP API manteniendo UI donde sea compatible; consultar [guía](development/frontend-integration.md).
6. **Foro de discusión de preguntas** — parte del MVP; los mocks actuales no representan backend terminado.
7. **Docker y automatización CI/CD** — construir y validar flujos reproducibles.
8. **Despliegue en producción** — después de completar integración, CORS por ambiente, pruebas, observabilidad y revisión operativa.

La integración de IA, Amazon Bedrock y agentes generadores de preguntas pertenece a una segunda etapa posterior al MVP.
