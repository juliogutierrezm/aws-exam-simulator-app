# Change summary

<!-- In 1–3 sentences, explain what changed and why. Keep this PR reviewable. -->

## Work reference and scope

- **Source:** <!-- Work item / issue / document URL or reference; use "Direct request" if none. -->
- **SDD level:** <!-- Simple | Standard | Critical -->
- **Execution mode:** <!-- Delegated | Guided | Manual; per-task if mixed -->
- **Work ID / approved spec & plan references:** <!-- If applicable; preserve durable approvals -->
- **Target branch:** <!-- Usually develop. Follow the approved release/hotfix process for exceptions. -->
- **Approved outcome / acceptance criteria:**
  <!-- What must work after this change? Summarize the approved behavior, not the full prompt history. -->
  -

## Implementation

- **Key changes:** <!-- Main components, services, or contracts changed. -->
  -
- **Important decisions / trade-offs:** <!-- Only decisions future reviewers need to know. If none, write N/A. -->
- **Out of scope:** <!-- Optional; remove if unnecessary. -->
- **Related PRs / durable documentation:** <!-- Optional links for multi-repo changes, architectural decisions, or retained specs. -->

## Verification evidence

<!-- Report actual execution only. PASS = executed and successful; FAIL = executed and failed; NOT VERIFIED = not executed or insufficient evidence. Delete non-applicable rows or mark N/A; never mark unexecuted checks PASS. -->

| Check | Status | Command, scenario, or evidence |
| --- | --- | --- |
| Build / type checking | NOT VERIFIED | |
| Applicable existing unit tests | NOT VERIFIED | |
| New/updated unit tests (when logic changes) | NOT VERIFIED | |
| Integration / API / browser (when applicable) | NOT VERIFIED | |
| Security / permissions (risk-based) | NOT VERIFIED | |
| Regression / acceptance checks | NOT VERIFIED | |

- **Environment and current gate:** <!-- Local / AWS DEV / PROD; READY_FOR_REVIEW is not release approval. -->
- **Pending developer-owned actions:** <!-- Terraform, deployment, login, release, or N/A -->
- **CI run / test artifact:** <!-- Link if available; do not paste raw logs. -->
- **Known failures, unverified required checks, or risks:** <!-- Explain blockers and next actions; write None only if confirmed. -->

## Review and release readiness

- [ ] Changes match the approved scope and acceptance criteria.
- [ ] Relevant tests were added or updated, or the omission is justified above.
- [ ] Required checks passed, or an authorized exception is linked below.
- [ ] No secrets, credentials, or sensitive data are introduced in code, logs, or this PR.
- [ ] Changes to shared contracts, configuration, or dependencies are documented and approved where required.

<!-- Critical work requires persistent functional and technical approvals. Do not self-approve. -->
- **Critical approvals (if applicable):** <!-- Links to functional and technical approval records. -->
- **Rollback / recovery plan (if applicable):** <!-- Especially for Critical changes and migrations. -->
- **Authorized exception (if applicable):** <!-- Reviewer, reason, and link; otherwise N/A. -->

<!-- Production validation and promotion to main are subsequent, separately authorized release gates. Do not mark this PR as production-validated before those checks occur. AI assistance does not replace human review. -->
