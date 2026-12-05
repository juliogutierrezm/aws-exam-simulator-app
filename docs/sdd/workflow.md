# CloudCase Hub — Lightweight SDD Workflow

> Version: 1.0 | Status: Proposed for adoption | Owner: project developer

## 1. Purpose and entry point

Use the least process that safely fits the risk. Work may originate from a GitHub Issue, a document, a bug report or a direct request. No ticket system, automation or agent framework is mandatory. Read root `AGENTS.md`, `docs/sdd/constitution.md`, this workflow, relevant scoped AGENTS.md files, architecture/contracts and active approved requirements before acting. Inspect the actual code and Git state. Report missing or conflicting instructions rather than inventing them.

| Intent | Action | Stop condition |
| --- | --- | --- |
| Analyze / diagnose | Read-only investigation, findings and risks | No source/config changes |
| Specify | Draft behavior and acceptance criteria | Scope approval |
| Plan | Draft technical approach, tasks, risks and verification | Implementation approval |
| Implement | Execute approved tasks in the authorized mode | Next real gate or completion |
| Validate / review | Run authorized checks, report evidence | No unrelated fixes; fix in-scope defects only if authorized |
| Change scope | Revise requirements and plan | Renew approval before material changes |

Minimum intake: source (if available), problem/outcome, users, expected behavior, observable acceptance criteria and constraints. Resolve material ambiguity; technical suggestions are not automatically requirements. Reuse existing approved decisions.

## 2. Two independent classifications

### Risk level

| Level | Examples | Preparation and approval |
| --- | --- | --- |
| Simple | Low-risk copy/UI fix, localized bug | Brief expected behavior and acceptance checks; developer confirms scope. No four-file set required. |
| Standard | Functional feature, moderate change | Spec, concise plan, tasks, verification strategy; explicit scope and implementation approval. May be one combined decision when all material details are clear. |
| Critical | Auth, authorization, sensitive data, IAM, migrations, significant shared contracts, destructive changes | Explicit spec, risk analysis, plan, tasks, security/regression checks, recovery/rollback; separate recorded functional and technical approvals before coding. |

Classify by impact, not time or lines changed. Raise the level when new risks emerge. For Critical work, the same developer may act in both owner/reviewer roles in this solo project; record both decisions separately, with date and scope/revision. The agent cannot approve either.

### Execution mode

| Mode | Default scope | Agent responsibilities |
| --- | --- | --- |
| Delegated | Angular, backend functional logic, CRUD, functional tests and documentation | Implement and validate explicitly authorized scope. |
| Guided | Docker, CI/CD, GitHub Actions/OIDC, Terraform, IAM, environments, cloud observability and deployment | Explain steps, propose commands/examples, review evidence. Developer edits and executes infrastructure/delivery work. |
| Manual | Core Python, Strands Agents, Bedrock agent logic, tools/evaluation | Teach, review and help debug. Developer writes the principal implementation. |

For mixed work, split tasks by mode; e.g. a Delegated Cognito feature may have a Guided Terraform change as a dependency. The agent may inspect infrastructure read-only, identify a required diff and prepare instructions, but must not change reserved files or run infrastructure commands without a separate, specific authorization. Local functional build/test commands are not cloud deployments. No mode authorizes a merge, release or live write by itself.

## 3. Workspace and durable records

Use `.sdd/<work-id>/` for working `spec.md`, `plan.md`, `tasks.md`, `validation.md` when needed. IDs can be a GitHub Issue number or a stable local ID. The directory is Git-ignored; no secrets, private data, transcripts, raw logs or large dumps. For Simple work, concise acceptance/validation in the issue or PR suffices.

Keep stable instructions and templates tracked. Preserve significant functional contracts in `docs/specs/`, decisions in `docs/architecture/`, API contracts in `docs/api/`, relevant evidence in `docs/audits/` or PR, and integration guidance in `docs/development/`. Before Critical implementation, persist approved scope, plan revision and approvals in a shared GitHub record or approved tracked document. Before any handoff that might lose `.sdd/`, preserve the approved snapshot and next task in an authorized persistent record. Never rely on ignored files as the sole approval trail. Do not duplicate durable documents unnecessarily.

## 4. Lifecycle

1. **Understand:** inspect Git branch/status, relevant code, dependencies, contracts and existing docs; classify risk and mode. Establish requirements and exclusions. Stop for material unresolved questions.
2. **Specify:** use `docs/sdd/templates/spec.md` for Standard/Critical. Link RF/NFR and AC identifiers. For Critical, record functional approval before technical implementation planning is finalized. For Standard, specification and plan can be reviewed together.
3. **Plan:** use `docs/sdd/templates/plan.md` and `docs/sdd/templates/tasks.md`. Identify actual paths, dependencies, risks, test strategy, mode per task and manual gates. Obtain explicit implementation approval; for Critical, persist technical approval separately. No application edits before approval.
4. **Implement:** work on the developer-authorized feature/fix branch. Preserve local and unrelated changes. For Delegated tasks, execute in order, add focused tests and correct in-scope failures. Do not stop for repeated approvals. Record actual evidence and task state after each meaningful step. For Guided/Manual, hand the next concrete step to the developer and review results; no autonomous implementation of reserved work.
5. **Verify:** run feasible approved local checks, then authorized DEV integration/E2E checks when relevant. Record `PASS`, `FAIL`, `NOT VERIFIED` per check and environment using `docs/sdd/templates/validation.md`. If a manual deployment or login is required, stop at that gate and resume the dependent validation after the developer confirms it. No repeated full audits when targeted regression is adequate.
6. **Review:** summarize approved outcome, material changes, actual evidence, risks, exceptions and docs in the PR. The developer reviews and authorizes Git actions. Required checks for the current gate must pass or have a documented authorized exception. Production has additional gates, not implied by DEV readiness.

### Resume / interruption protocol

On continuation, inspect `git status --short`, `git diff`, staged and untracked changes, existing spec/plan/tasks and durable approval references. Do not reset, stash, overwrite, or restart existing work without authorization. Resume the first incomplete authorized task with dependencies satisfied. If interrupted, update tasks with completed IDs, evidence, pending IDs, blockers and exact next action; do not label partial work done. If an approved snapshot is missing, recover it from the shared record or ask only for the missing material decision. Do not promise indefinite execution. Stop only at a required approval, developer-owned action, material new risk/scope change, genuine unresolved blocker, session/tool limit, or actual completion.

## 5. Verification and evidence

| Check | Simple | Standard | Critical |
| --- | --- | --- | --- |
| Build/typecheck | Relevant code | Required for affected projects | Required for affected projects |
| Existing unit suites | Relevant | Required where available | Required where available |
| New/changed logic tests | When testable | Positive and failure paths | Include security and edge cases |
| API/browser/integration | When relevant | Acceptance and regression | Explicit risk-based coverage, including negative authorization cases where relevant |
| Data/security/recovery | Affected surfaces | Relevant risks | Explicit controls, rollback/recovery plan and evidence appropriate to gate |
| Infrastructure/release | Only when relevant and separately authorized | Guided, separately authorized | Guided, explicit release approval |

Inspect actual package scripts and config first. `PASS` means the check ran successfully; `FAIL` means it ran and failed; `NOT VERIFIED` means it did not run or evidence is insufficient. A non-applicable check may be omitted or marked N/A with rationale. Do not conflate local, DEV and PROD; do not weaken tests, hide warnings, or treat mocked tests as runtime proof. Mandatory unverified/failed checks block the relevant promotion unless the developer records reason, impact, scope, owner and exception. Critical security controls cannot be waived in violation of higher policies. Report nonblocking warnings without expanding scope.

## 6. Git and delivery policy

Current flow: `feature/*` (or approved `fix/*`) → PR to `develop` → separately approved release to `main`. DEV integration is not a production deployment; branch and environment strategy may evolve in Guided DevOps work. Do not introduce staging branches or assume a branch triggers a deployment. Check branch and status before changes. Developer handles branch creation, staging, commits, push, PR, merge and releases unless explicitly authorizing a specific action. Never force-push, bypass review, reset history, or stage secrets/generated artifacts. Use focused commits, review `git diff --cached --name-only` and `git diff --cached --check` before committing. PR uses `.github/pull_request_template.md`.

## 7. Lifecycle states and Definition of Done

Record states according to evidence; do not automatically advance them. Simple work may skip formal spec/plan states.

| State | Meaning |
| --- | --- |
| SPEC_APPROVED | Functional scope and acceptance approved |
| PLAN_APPROVED | Technical approach, tasks, mode and gates authorized |
| IN_PROGRESS | Implementation or validation underway |
| BLOCKED | Pending specific decision, dependency, or unresolved issue; record next action |
| READY_FOR_DEV_VALIDATION | Implementation/local checks complete; DEV validation still needed |
| READY_FOR_REVIEW | Required checks for integration gate complete or authorized exceptions; docs/evidence ready |
| MERGED_DEVELOP | Merge confirmed by developer or Git evidence |
| RELEASE_READY | Separately defined production controls and authorization complete |
| RELEASED | Production deployment and required verification confirmed |

For local-only/documentation work, proceed to READY_FOR_REVIEW without unnecessary DEV deployment. For functional work, readiness for DEV and PR are different gates. A merge does not imply RELEASE_READY or RELEASED. Completion at each gate means approved scope satisfied for that gate, tests/evidence recorded, open risks disclosed, no missing mandatory controls without an exception. Human review and production release remain separate.

## 8. Agent handoff format

Report concise scope/risk/mode, changes and material decisions, executed checks/results, known risks and current state/next gate. For interrupted work include completed/pending task IDs and exact blocker. Do not replace execution with repeated proposals or claim unverified work complete.
