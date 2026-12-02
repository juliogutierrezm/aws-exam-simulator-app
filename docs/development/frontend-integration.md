# Integración Angular con AWS

## Estado actual en DEV

CloudCase Hub usa Angular 20 como SPA y AWS como fuente de identidad y persistencia. El frontend inicia sesión con Amazon Cognito, conserva una sesión renovable y envía el access token mediante el interceptor HTTP. Las rutas privadas están protegidas por guard y los datos propios de cada usuario se obtienen de la API autenticada.

La API expone once endpoints de negocio autenticados:

| Método y ruta | Uso en el frontend |
|---|---|
| `GET /questions` | Catálogo público sanitizado, sin claves de respuesta. |
| `GET /questions/availability` | Disponibilidad dinámica por certificación y filtros. |
| `POST /attempts` | Creación de prácticas y de uno de los ocho exámenes. |
| `GET /attempts/{attemptId}` | Estado y respuestas persistidas de un intento. |
| `GET /attempts/{attemptId}/questions` | Preguntas asignadas al intento activo. |
| `PUT /attempts/{attemptId}/answers/{questionId}` | Guardado de respuesta y marca de revisión. |
| `POST /attempts/{attemptId}/complete` | Finalización y evaluación en servidor. |
| `POST /attempts/{attemptId}/cancel` | Cancelación remota de un intento activo. |
| `GET /attempts/{attemptId}/result` | Resultado, claves y feedback después de completar. |
| `GET /users/me/attempts` | Historial paginado del usuario. |
| `GET /users/me/statistics` | Resumen, tendencia y rendimiento histórico. |

## Autenticación y sesión

Los identificadores públicos de Cognito y la URL de la API se configuran por entorno. El cliente no usa un client secret. El servicio de autenticación obtiene los tokens de Cognito, el guard impide entrar a rutas privadas sin sesión y el interceptor adjunta `Authorization: Bearer <AccessToken>` únicamente a la API configurada.

Ante un `401`, el interceptor intenta renovar la sesión una vez y repite la solicitud con el token nuevo. Si la renovación falla, se limpia el estado de autenticación y se vuelve al acceso. El estado local asociado a intentos está separado por usuario para evitar que una sesión vea datos efímeros de otra.

## Intentos y persistencia

El backend selecciona y asigna las preguntas. En prácticas, la pantalla consulta disponibilidad cada vez que cambian servicio o dominio, descarta respuestas HTTP tardías y limita la cantidad a `min(disponibilidad, 100)`. Los ocho exámenes usan una fuente fija de 65 preguntas y la API confirma su asignación al crear el intento.

Las respuestas se guardan en orden. La finalización espera las escrituras pendientes y queda bloqueada si alguna falló. Una respuesta incierta no provoca una creación o escritura duplicada: el cliente consulta el estado remoto antes de permitir un nuevo intento. La cancelación también espera escrituras en curso, permite descartar una sesión con un guardado fallido y reconcilia el estado cuando la respuesta de red es incierta.

Al recargar, el frontend recupera el mismo `attemptId`, sus preguntas, respuestas y posición. Los intentos completados o cancelados no pueden modificarse ni finalizarse de nuevo. DynamoDB y `durationSeconds` calculado por el backend son la fuente de verdad; la memoria y `localStorage` solo conservan estado efímero de interfaz.

## Resultados, historial y estadísticas

Después de completar, resultados y revisión consumen `GET /attempts/{attemptId}/result`. Las claves correctas y el feedback solo aparecen en ese estado. El historial usa paginación opaca y las estadísticas distinguen su cobertura: el resumen recorre el historial disponible, mientras el rendimiento detallado analiza hasta los 20 intentos completados recientes y expone si la cobertura está truncada.

`totalQuestions` representa preguntas incluidas en intentos completados. No equivale necesariamente a preguntas respondidas, porque los registros históricos no ofrecen esa precisión en todas las coberturas. La duración se muestra con segundos para sesiones menores a un minuto y con minutos/segundos u horas/minutos para sesiones mayores.

## Contenido estático y banco privado

El frontend publica taxonomía, servicios, dominios, conceptos, patrones e iconos necesarios para navegación y presentación. El banco privado, las claves correctas y el feedback de evaluación se retiraron de `public/` y no deben aparecer en los bundles. Los nombres de propiedades TypeScript que describen respuestas no constituyen contenido del catálogo.

## Limitaciones y trabajo pendiente

- El temporizador de examen es visual; el backend mide duración con timestamps del servidor y no impone el límite de 130 minutos.
- El componente y el mock de debate se conservan para desarrollo posterior, pero `questionDiscussions` está deshabilitado en DEV. No existe un foro persistente.
- No hay funciones de inteligencia artificial implementadas.
- El detalle de rendimiento estadístico está limitado a los 20 intentos completados más recientes.
- CORS de DEV permite `http://localhost:4200`.
- `environment.prod.ts` todavía contiene los identificadores y la URL de DEV. Debe reemplazarse antes de configurar o desplegar producción.
- Los errores de API Gateway pueden no compartir el formato de error de Lambda; la interfaz usa mensajes recuperables y conserva el identificador del intento cuando corresponde.

Para rutas y esquemas consulta [Contrato API](../api/api-contract.md) y [OpenAPI](../api/openapi.yaml). La topología de AWS se describe en [Arquitectura del sistema](../architecture/system-architecture.md).
