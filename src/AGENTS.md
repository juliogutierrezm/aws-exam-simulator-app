# AGENTS.md — Angular frontend

Inherits root `AGENTS.md`, `docs/sdd/constitution.md` and `docs/sdd/workflow.md`. Read relevant API contracts and `docs/development/frontend-integration.md` (verify freshness). This file applies under `src/`.

## Context and boundaries

Known baseline: Angular 20 standalone components, TypeScript, RxJS, Amplify/Cognito, lazy routes, API service/models, auth guard/interceptor, environment config, feature components and shared UI. Inspect actual structure under `src/app/` and `src/environments/`; use existing components, services and state patterns. Do not import corporate Angular module/Material/Karma assumptions.

- Preserve responsive layouts, light/dark theme, accessibility, keyboard navigation and existing visual language. Reuse shared UI and CSS patterns.
- Prefer typed DTOs, service boundaries and consistent loading/error/empty states. Avoid duplicate network calls, unnecessary subscriptions and unrelated refactors.
- Backend is authority for attempts, scoring, question versions and ownership. Guards and UI visibility are not authorization. Do not expose answer keys before completed review, bypass server state, or use mock data as production fallback for protected flows.
- Use existing Cognito/Amplify client and token handling. Restrict auth headers to intended API, never log/store additional raw tokens or secrets; preserve user-scoped state, logout cleanup and refresh behavior. Authentication/authorization changes are Critical.
- Discussions: only in detailed completed-attempt review, not results or active sessions; preserve grouped counts, deferred loading, server `isOwner` and tombstone rules, plain text rendering. DEV local enabled / PROD disabled per reported baseline; confirm current files, no unapproved flag changes.
- Maintain API compatibility; update shared contracts and tests for approved changes. Do not change environment targets, dependencies or build tooling without approval.

## Verification

Inspect root package.json, Angular config and current runner. Run focused tests and applicable full suite noninteractively using supported scripts, plus `npx ng build` or verified equivalent. Record exact invocation and budgets/warnings. Use configured type checks if present; do not invent a script. Test relevant auth/permissions, error states, API integration, loading, responsive and theme behavior using authorized browser/DEV sessions. Developer logs in manually; never capture passwords or tokens. Do not claim frontend checks verify AWS authorization. Report NOT VERIFIED when browser, network or environment unavailable.

## Handoff

List affected components/services/contracts and tests, acceptance coverage, remaining risks and next gate. No release or infrastructure edits. In-scope corrections may continue under an approved Delegated plan; unrelated improvements require new scope.
