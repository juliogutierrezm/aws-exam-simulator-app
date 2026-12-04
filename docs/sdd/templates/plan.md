# Technical Implementation Plan — <feature title>

> **Work ID:** <same ID as spec.md>
> **SDD level:** Standard | Critical
> **Execution mode:** Delegated | Guided | Manual (or per-task for mixed work)
> **Spec reference:** <relative path or shared link to approved specification>
> **Status:** Draft | In Review | Approved
> **Owner:** <responsible developer/team>
> **Approval reference:** <review URL/person/date; persistent record required for Critical>
> **Last updated:** <YYYY-MM-DD>

<!--
AGENT GUIDANCE — Remove this comment from the completed plan if desired.
- Use for Standard/Critical work. Simple changes normally need no separate plan file.
- First read AGENTS.md, docs/sdd/constitution.md, docs/sdd/workflow.md, docs/architecture/ (if present), and the approved spec.
- This document describes HOW to satisfy the approved WHAT/WHY. Do not add requirements or alter scope silently.
- Inspect actual repository code and configuration before naming modules, paths, commands, or integrations.
- Separate VERIFIED current behavior from PROPOSED changes and UNKNOWN dependencies. Never invent backend behavior.
- Prefer the smallest maintainable solution: pragmatic SOLID, KISS, DRY, YAGNI, clean code, and compatibility with existing patterns.
- Never include secrets, credentials, user data, or real production values.
- Planning only: do not modify application code, install dependencies, or run destructive operations without explicit authorization.
- Keep this plan concise; remove optional sections and rows that do not apply.
-->

## 1. Summary and approved scope

**Goal:** <one or two sentences describing the intended outcome>

**Approved requirements:** <RF-01, RF-02, ...>

**Excluded from this change:** <relevant out-of-scope boundaries from the spec>

**Repository / impacted systems:** <repo(s), environment(s), or external dependencies>

## 2. Current state and impact analysis

Describe the relevant existing implementation, citing file paths, symbols, or configuration. Do not copy sensitive values.

| Area | Verified current behavior / evidence | Planned impact |
| --- | --- | --- |
| <component/service/API> | <file path and observation> | <smallest required change> |

**Dependencies and external contracts:** <API endpoints or response shapes, authentication/permissions, data model, other repos; mark unknowns>

**Compatibility / regression considerations:** <what must remain unchanged>

## 3. Proposed technical approach

Briefly outline how the solution works, its major steps, and how existing code will be reused.

1. <Implementation step or design decision>
2. <Implementation step or design decision>

**Design principles applied:** <Explain material choices: single responsibility, reuse over duplication, simplest feasible approach, no speculative work. Avoid generic slogans.>

### Technical decisions (only when non-obvious)

| Decision | Chosen approach and rationale | Alternative considered / why not |
| --- | --- | --- |
| <decision> | <approach and reason> | <alternative and tradeoff> |

### Planned file or contract changes

| Path / interface | Proposed change | Requirement(s) |
| --- | --- | --- |
| `<verified path or contract>` | <specific change, not code> | RF-01 |

**New dependencies / schema / infrastructure changes:** None expected | <list and approval required>

**Execution boundaries / developer-owned actions:** <mode per area; explicit manual Git, AWS, Terraform, login or deployment gates; no implicit authorization>

## 4. Security, reliability, and observability

Only include relevant items; identify where verification must occur.

- **Security / permissions:** <input validation, authentication, backend authorization, user/ownership isolation, secrets, client exposure>
- **Error handling / reliability:** <expected failures, retries, idempotency, compatibility, rollback safety>
- **Observability:** <safe logs, error context, tracing or diagnostics; avoid sensitive payloads>
- **Data changes / rollback (Critical or when applicable):** <migration safety, recovery, rollback owner/steps; otherwise N/A>

## 5. Verification strategy

List checks appropriate to the changed behavior and repository tooling. Inspect existing scripts/configurations; do not assert tools exist without evidence.

| Check / scenario | Requirement(s) | How to verify (command or method) | Expected outcome |
| --- | --- | --- | --- |
| Build / type checking | <affected RFs> | `<verified repository command>` | Completes without errors |
| Existing applicable unit tests | <affected RFs> | `<verified test command>` | Tests pass |
| New or updated unit tests (if testable logic changes) | RF-01 | <test name or scenario> | <observable result> |
| Integration / API / browser / E2E (if applicable) | RF-02 | <method; authorized environment> | <observable result> |
| Security / regression (risk-based) | <RF/NFR> | <specific check> | <expected result> |

**Testing gaps and mitigations:** <Missing CI/test infrastructure, unavailable environments, manual verification, or approval needed. Use NOT VERIFIED until executed.>

**Acceptance traceability:** Every applicable RF/acceptance scenario in `spec.md` must map to at least one planned verification; if a requirement cannot be verified, record the gap before approval.

## 6. Risks, assumptions, and dependencies

| Item | Impact | Mitigation or owner | Status |
| --- | --- | --- | --- |
| <risk / unknown / dependency> | <Low / Moderate / High> | <action / owner> | Open |

<!-- Replace the sample row with actual risks; use separate values in each column. -->

## 7. Implementation readiness and approval

- [ ] The spec is approved and the plan stays within its scope.
- [ ] Relevant repository code and contracts were inspected.
- [ ] Significant design choices, dependencies, and risks are identified.
- [ ] All applicable RFs have a planned verification path.
- [ ] Required security, compatibility, and rollback considerations are addressed.
- [ ] Approval to implement is obtained (persistent functional and technical approvals for Critical work).

**Decision:** Draft | Changes Requested | Approved
**Approved spec revision / technical approver / date:** <persistent reference for Critical>
**Approval evidence:** <review link or other approved record; never invent approval>
**Next phase:** Generate or refine `tasks.md`; implement only after authorization. Report changes to approved scope before proceeding.
