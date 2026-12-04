# AGENTS.md — AWS Lambda backend

Inherits root rules and workflow; applies under `backend/`. Read architecture, data model, API contract/OpenAPI and relevant feature specs. Inspect actual files before editing.

## Architecture and implementation

Known baseline: TypeScript source, Node.js 24.x Lambda runtime, esbuild CommonJS bundles, API Gateway HTTP API payloads/JWT, DynamoDB; `src/functions`, `src/application`, `src/infrastructure`, `src/shared`, tests and `esbuild.config.mjs`. Verify versions and paths against the checkout. This is not a MySQL or Lambda Layers project by default.

- Keep transport/handler, application logic and DynamoDB adapters separated. Reuse actual shared auth, validation, configuration and response helpers. Validate untrusted input and produce consistent HTTP contracts and safe errors.
- Derive identity from trusted authenticated context, not request-supplied user IDs. Enforce ownership and authorization on every protected action. Never return private author identifiers or raw internal errors. Preserve no-store policy where established.
- Respect exact question/catalog version and server authority for attempts, scoring and feedback; no early answer disclosure. Do not mutate published versioned content in place without an approved versioning strategy.
- Preserve DynamoDB keys, indexes, access patterns and conditional/transactional invariants. Prefer targeted access where appropriate; do not introduce scans or new indexes without documented impact (existing scans may be intentional MVP debt). Consider pagination, concurrency, idempotency, retries and cost. No direct live table mutations, migrations or seed operations without separately authorized developer action.
- Discussions: preserve completed-attempt/question/version authorization, alias privacy, server-derived `isOwner`, tombstones, counter consistency, rate limiting and request idempotency according to the approved spec.
- For approved API changes, specify method/path/auth, payload/status, version and compatibility; update contract/OpenAPI and check route-to-handler packaging consistency. Terraform routes/IAM are Guided; propose the needed change, do not implement it autonomously.
- Use existing environment contracts, validate required configuration, no hardcoded credentials, no sensitive payload logging. Minimize dependencies and unrelated changes.

## Local verification

From `backend/`, verify scripts then run `npm test`, `npm run typecheck`, `npm run build` for affected changes. Verify relevant handler contracts, negative auth cases, privacy, validation and data invariants. Include focused tests and regression suite. Confirm imports/bundle/handler mapping as far as local files allow. Local build produces an artifact, not a deployment. Do not version generated bundles. Mocked tests do not establish actual AWS IAM, integration, runtime or DynamoDB behavior.

DEV tests only under explicit authorization with scoped test accounts/data and cleanup through approved interfaces; never scan or edit live data merely to construct fixtures. No raw JWT, secrets or personal data in evidence. Report local, integration and runtime checks separately. Do not execute Terraform, deploy functions, change IAM or invoke PROD automatically; hand off to the developer when needed.
