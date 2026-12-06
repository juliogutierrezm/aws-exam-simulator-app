# CC-001 — User Account Management

**Estado:** Aprobado funcionalmente (r1) y técnicamente; aceptación DEV completa y CC-001 `READY_FOR_REVIEW`.  
**Riesgo:** Critical — autenticación.  
**Aprobación funcional:** 2026-12-03  
**Aprobación técnica:** 2026-12-05  
**Modos:** Delegated (frontend y pruebas); Guided (Terraform/Cognito y acciones cloud).

## Aprobaciones

- **Funcional r1:** aprobada explícitamente por el desarrollador en esta conversación el 2026-12-03.
- **Técnica:** aprobada explícitamente por el desarrollador el 2026-12-05, manteniendo el alcance funcional r1.
- **Límite:** estas aprobaciones no autorizan cambios de infraestructura por el agente, operaciones AWS, aplicación Terraform, despliegue, merge ni release.

## Evidencia Guided de Cognito DEV

Reportada por el desarrollador el 2026-12-05: Terraform `fmt` y `validate` aprobados; plan con `0 add, 2 change, 0 destroy`; apply exitoso. Se conservaron el User Pool, el App Client y las cuentas originales. La configuración efectiva tiene `auto_verified_attributes = ["email"]`, `prevent_user_existence_errors = "ENABLED"`, auto-registro habilitado y recuperación mediante correo verificado. El desarrollador verificó con éxito un registro real usando correo como username convencional, su confirmación por código y el login Angular con la nueva cuenta. El agente no ejecutó comandos AWS/Terraform ni modificó `cognito.tf`.

## Aceptación funcional en Cognito DEV

El desarrollador reportó el 2026-12-05 que completó la validación manual desde Angular local contra Cognito DEV con **20/20 criterios PASS**:

- Registro: **4/4 PASS** — formulario de correo/contraseña, validación de requisitos de contraseña, registro y recepción del código.
- Confirmación y reenvío: **5/5 PASS** — solicitud/recepción de nuevo código, código incorrecto con error recuperable, confirmación válida y retorno al login.
- Recuperación: **5/5 PASS** — solicitud/recepción del código, cambio de contraseña, rechazo de la anterior y login con la nueva.
- Regresión/compatibilidad: **6/6 PASS** — login existente, preguntas/estadísticas, Question Discussions desde revisión, sesión tras recarga, logout y temas claro/oscuro con experiencia móvil.

Esta evidencia fue proporcionada por el desarrollador; no representa pruebas manuales ejecutadas por el agente.

## Objetivo y actores

Permitir que nuevos usuarios creen una cuenta y administren la verificación de correo y la recuperación de contraseña mediante el User Pool Cognito existente. Los actores son usuarios nuevos y existentes de CloudCase Hub.

## Alcance aprobado

- **RF-01 — Registro:** una persona no autenticada puede registrarse con correo y contraseña; el correo será su nombre de usuario de Cognito.
- **RF-02 — Confirmación:** la persona puede confirmar la cuenta con el código enviado por correo. Tras confirmar, vuelve al login existente y puede autenticarse.
- **RF-03 — Reenvío:** la persona puede solicitar el reenvío del código de confirmación.
- **RF-04 — Recuperación:** la persona puede solicitar un código por correo y usarlo para establecer una contraseña nueva.
- **NFR-01 — Seguridad:** contraseñas y códigos se envían a Cognito; no se registran ni almacenan en la aplicación. Los mensajes no deben exponer información sensible de la cuenta.
- **NFR-02 — Compatibilidad:** preservar login, restauración/renovación/cierre de sesión, rutas protegidas, motor de evaluación y Question Discussions.

## Exclusiones y aceptación

No incluye perfiles o atributos adicionales, endpoints backend, cambios del contrato API, nuevos pools/clientes, migraciones de usuarios, nuevas funciones de producto ni cambios a evaluación o discusiones.

Aceptación: un usuario nuevo puede registrarse, confirmar correo y entrar; puede reenviar el código; puede completar recuperación y entrar con la contraseña nueva; errores/códigos inválidos o vencidos nunca aparentan éxito; las sesiones existentes y rutas privadas conservan su comportamiento; evaluación y discusiones no sufren cambios funcionales.

## Precondición resuelta

La configuración DEV efectiva confirma que el pool existente acepta correo como username convencional, auto-registro y verificación/recuperación por email. No se necesita otro cambio de infraestructura para la implementación frontend.

Todo trabajo Terraform continúa en modo Guided y es propiedad del desarrollador. La modificación manual existente de `infra/terraform/environments/dev/cognito.tf` debe preservarse; no se autorizan más cambios de infraestructura para CC-001. No cambiar pool ID, cliente, cuentas ni estado remoto.

## Cierre de validación

Automatización local ejecutada por el agente: focused login component tests **5/5 PASS**; `npm test` **138/138 PASS**; `npx ng build` **PASS** con advertencia de bundle inicial (682.77 kB frente a presupuesto de advertencia de 500 kB) y advertencias de presupuesto de estilos en home, quiz-session y Question Discussions; `git diff --check` **PASS**. Terraform `fmt`, `validate`, plan `0 add / 2 change / 0 destroy` y apply son evidencia proporcionada por el desarrollador, no ejecutada por el agente.

Limitaciones: la aceptación DEV fue manual y reportada por el desarrollador, no automatizada por el agente. Los avisos de presupuesto de build se mantienen fuera del alcance. Producción permanece **NOT VERIFIED**; no se desplegó ni validó.
