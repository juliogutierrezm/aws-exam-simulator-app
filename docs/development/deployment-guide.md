# Despliegue en AWS DEV

> Guía operativa basada en `infra/terraform/` del repositorio. Requiere acceso autorizado a la cuenta/estado DEV. No acredita que el despliegue se haya ejecutado en esta tarea.

## Preparación

1. Confirma rama y cambios pendientes; no incluyas cambios de otros trabajos en el despliegue.
2. Instala y valida dependencias del backend: `cd backend && npm ci && npx tsc --noEmit && npm run build`.
3. Comprueba identidad/perfil AWS DEV con `aws sts get-caller-identity --profile <perfil-dev>`.
4. Lee `infra/terraform/environments/dev/backend.tf`, `variables.tf`, `versions.tf` y cualquier `*.tfvars` autorizado localmente. No expongas valores sensibles.

El provider y el backend Terraform están en `us-east-1`; el backend remoto es S3. El bootstrap define versionado, bloqueo de acceso público y cifrado AES256 para el bucket de state. Bootstrap está separado bajo `infra/terraform/bootstrap`. La configuración de backend referencia un bucket y key concretos: no dupliques su estado localmente ni crees otro bucket para el entorno existente.

## Comandos de Terraform

Desde `infra/terraform/environments/dev`:

```bash
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan -out=dev.tfplan
terraform show dev.tfplan
terraform apply dev.tfplan
```

Revisa el plan antes del apply y aplica solo con autorización operativa correspondiente. Los comandos de Terraform son instrucciones; no se ejecutaron al escribir esta guía. Si cambias tablas/roles/rutas, considera los efectos sobre datos persistentes y permisos antes de aprobar el plan.

En Windows Git Bash selecciona las credenciales mediante `export AWS_PROFILE=<perfil-dev>` antes de Terraform. En PowerShell usa `$env:AWS_PROFILE = '<perfil-dev>'`. No pases secretos en argumentos visibles. Excluye `dev.tfplan`, state, `.terraform/` y `.tfvars` privados del control de versiones.

Para consultar CloudWatch Logs desde Git Bash en Windows, evita la conversión automática de rutas tipo `/aws/...` a rutas Windows de MSYS:

```bash
MSYS_NO_PATHCONV=1 aws logs filter-log-events \
  --log-group-name /aws/lambda/cloudcase-hub-dev-query-questions \
  --profile <perfil-dev>
```

La variable se aplica solo a ese comando. En PowerShell no se requiere `MSYS_NO_PATHCONV`.

## Build y empaquetado

`infra/terraform/environments/dev/lambda.tf` toma archivos de `backend/dist/` y los empaqueta con `archive_file`. El build debe preceder a `terraform plan`, pues el hash del ZIP se calcula desde el artefacto compilado. Runtime declarado: Node.js 24.x. Terraform también configura variables de tablas y catálogo activo.

## Recursos que declara el entorno

- Cognito User Pool y public web client.
- API Gateway HTTP API, stage `$default`, JWT authorizer, nueve rutas y CORS local.
- Lambdas de health y los nueve handlers API; roles con políticas diferenciadas para intentos, contenido y CloudWatch Logs.
- Tablas DynamoDB `content` y `user_data`, `PAY_PER_REQUEST`, PK/SK y GSI1.

El entorno no declara un `outputs.tf` para el API URL; `api-id` en OpenAPI es un placeholder que se debe reemplazar con el endpoint mostrado por API Gateway. La API actual permite CORS desde `http://localhost:4200`; no documentes esto como CORS listo para producción. El entorno no declara alarmas CloudWatch ni pipeline CI/CD.

## Verificación posterior

- En Terraform y consola, confirma que las Lambdas esperadas tengan runtime y artefacto desplegado.
- Ejecuta pruebas HTTP con un usuario DEV y tokens temporales; nunca guardes tokens reales en el repo.
- Consulta CloudWatch Logs en los grupos `/aws/lambda/cloudcase-hub-dev-<nombre-funcion>` correspondientes y revisa errores/latencia.
- Revisa `tests/api/responses/` como snapshots históricos. Los archivos `.headers` contienen request IDs y fechas de respuestas previas; no los presentes como evidencia de una ejecución recién realizada.
- Confirma manualmente CORS/preflight desde el origen esperado y separa lo probado de lo inspeccionado por código.

## Manejo de secretos y estado

El cliente Cognito no tiene client secret en Terraform. Los JWT y credenciales AWS sí son sensibles. No los incluyas en ejemplos reales, screenshots, auditorías nuevas o ficheros de configuración. El estado Terraform remoto puede contener valores operativos sensibles: accede únicamente con IAM autorizado y no lo descargues o publiques como documentación.
