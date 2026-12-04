# AGENTS.md — Infrastructure and DevOps

Inherits root instructions. Applies under `infra/` and to all delivery/infra work anywhere in the repository (including `.github/workflows/`, container definitions and cloud configuration). Default mode: Guided. Risk is classified separately; IAM/auth/security changes are Critical.

## Learning and authorization boundary

The developer performs infrastructure implementation and cloud operations to learn DevOps. The agent may inspect files read-only, explain concepts, review designs, propose concrete diffs/commands in chat, and analyze developer-provided command output. It may not edit infrastructure/delivery files, run Terraform or AWS operations, install tools, create resources, change remote state, configure CI/CD, build/push images or deploy unless the developer explicitly authorizes that specific action. A functional plan approval does not grant this permission. A narrow exception must be recorded with scope and does not change the default mode.

This boundary also covers Docker/ECR, GitHub Actions, OIDC, IAM, environments, observability setup, release automation and rollback operations. No new resources or environments are implied by adopting SDD. Existing Terraform remote-state configuration, if present, must be preserved; do not assume it is missing or migrate it automatically.

## Context and review

Reported baseline: Terraform DEV under `infra/terraform/environments/dev`, AWS API Gateway/Cognito/Lambda/DynamoDB/IAM. Review actual provider/backend configuration and `docs/development/deployment-guide.md` before proposing commands. Confirm target account, region, environment, workspace and intended change through safe developer evidence. Never expose credentials, state, plan files, tokens or private values. Explain costs, privilege scope, destructive/replacement risks, data migration and rollback considerations. Use approved resources only.

## Manual gates

For an approved feature requiring a cloud change, identify exact dependency, expected effect, local artifact prerequisites and safe verification steps. Developer runs applicable `terraform fmt -check`, `terraform validate`, `terraform plan -out=<approved-name>.tfplan` in correct initialized environment. These are candidate commands, not evidence; planning may contact AWS and access state. Review sanitized plan summary and any unexpected replacements/deletions; stop on drift or unexpected scope. Developer explicitly authorizes and executes apply; no automatic apply/destroy, state manipulation, credential changes or release. Keep artifacts, state and logs out of Git. Validate deployed version/runtime separately after confirmed deployment. A plan is not an apply; neither proves functional acceptance.

Record actual environment, commands/results, risks and next developer action. Keep DevOps learning work separate from functional code and do not add pipelines or container tooling as part of SDD adoption.
