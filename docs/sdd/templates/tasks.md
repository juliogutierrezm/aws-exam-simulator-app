# Implementation Tasks — <feature title>

> **Work ID:** <same ID as spec.md and plan.md>
> **SDD level:** Standard | Critical
> **Execution mode:** Delegated | Guided | Manual (or per-task for mixed work)
> **Specification:** <path or link to approved spec.md>
> **Technical plan:** <path or link to approved plan.md>
> **Status:** Draft | Ready | In Progress | Blocked | Completed
> **Owner:** <developer/team>
> **Implementation approval:** <review reference, approver, date; persistent record required for Critical>
> **Last updated:** <YYYY-MM-DD>

<!--
AGENT GUIDANCE — Remove this comment from the completed task list if desired.
- Use this template for Standard/Critical work. Simple changes do not require a separate tasks file.
- Read AGENTS.md, docs/sdd/constitution.md, docs/sdd/workflow.md, the approved spec, and the approved plan.
- Planning only until implementation is explicitly authorized. Do not change application code merely because tasks were generated.
- Break the approved plan into small, ordered, independently verifiable tasks. Do not enforce arbitrary time estimates.
- Assign each task a stable ID, requirements (RF/NFR), prerequisites, concrete deliverable, and objective "Done when" condition.
- Include test work with the relevant implementation task or as a separate task when dependencies require it.
- Avoid speculative features, unrelated refactoring, and duplicative documentation (SOLID, KISS, DRY, YAGNI).
- Keep paths/commands grounded in the actual repository; do not invent integrations, scripts, or test results.
- Record status and blockers accurately. Check a task only after its completion conditions have been verified.
- Never store secrets, private data, raw logs, or sensitive evidence in these tasks.
-->

## 1. Scope and execution rules

**Objective:** <one-sentence summary of the approved change>

**Included requirement IDs:** <RF-01, RF-02, NFR-01, ...>

**Out of scope:** <scope boundaries from the specification>

**Execution rules:** Resume existing changes; execute Delegated tasks within approved scope until a real gate, blocker, interruption or completion. Guided/Manual tasks remain developer-owned. Do not repeatedly request approval for covered work. Follow task dependencies; keep diffs limited; stop and request review if new requirements, security risks, API contract changes, or significant design deviations are discovered. Update the spec/plan and obtain renewed approval when scope changes.

## 2. Task checklist

<!-- Replace these examples with real tasks; retain stable IDs. -->

- [ ] **T-01 — <task title>**
  - **Requirement(s):** RF-01
  - **Mode / executor:** <Delegated / Guided / Manual; agent or developer>
  - **Depends on:** None
  - **Work:** <specific change or test to implement, grounded in the approved plan>
  - **Done when:** <observable result and relevant unit-test/verification condition>
  - **Evidence:** <test name, command/output summary, CI link, or NOT VERIFIED reason once attempted>

- [ ] **T-02 — <task title>**
  - **Requirement(s):** RF-02, NFR-01
  - **Mode / executor:** <Delegated / Guided / Manual; agent or developer>
  - **Depends on:** T-01
  - **Work:** <specific change, including appropriate negative/error-path tests>
  - **Done when:** <verifiable behavior, test result, and compatibility condition>
  - **Evidence:** <actual verification reference or NOT VERIFIED reason>

- [ ] **T-03 — Verify acceptance and regression**
  - **Requirement(s):** <all applicable RF/NFR IDs>
  - **Mode / executor:** <Delegated / Guided / Manual; agent or developer>
  - **Depends on:** All implementation tasks
  - **Work:** Run repository-supported build, relevant existing unit tests, new/updated tests, and risk-based API/UI/integration/security checks as specified in plan.md.
  - **Done when:** Results are recorded as PASS, FAIL, or NOT VERIFIED; all mandatory gates pass or an authorized exception is documented; each acceptance criterion has evidence or an explicit gap.
  - **Evidence:** <validation.md, PR check summary, CI run, or approved exception reference>

## 3. Requirement-to-task traceability

| Requirement / acceptance scenario | Implementing task(s) | Verification task or check |
| --- | --- | --- |
| RF-01 / AC-01 | T-01 | <unit test or acceptance check> |
| RF-02 / AC-02 | T-02 | <unit/integration check> |

<!-- Ensure every approved RF and relevant acceptance scenario is accounted for. Remove example rows. -->

## 4. Blockers and deviations (only when needed)

| Task | Blocker or proposed deviation | Impact | Resolution / approval reference |
| --- | --- | --- | --- |
| <T-ID> | <brief description> | <RF, schedule, security, contract, or tests> | <Open / reference> |

Do not silently expand the work. If the plan changes materially, pause implementation and obtain the required approval before proceeding.

## 5. Continuation checkpoint

**Current branch / base:** <actual branch and relevant commit; record local modifications>
**Approved spec and plan revisions / references:** <durable approval record>
**Completed task IDs and evidence:** <actual IDs and check references>
**Pending task IDs:** <ordered IDs and unmet dependencies>
**Current blocker / manual gate:** <specific cause or none>
**Exact next action:** <first runnable task; do not restart work>

Update this checkpoint after meaningful progress and before ending an interrupted session. Preserve the approved snapshot in a shared record if the ignored workspace may be lost. Never claim a partial task complete.

## 6. Completion handoff

- [ ] All required tasks are checked based on actual evidence.
- [ ] Approved RFs and acceptance scenarios have implementation and verification coverage, or documented gaps.
- [ ] Applicable build and unit tests were executed and results recorded truthfully.
- [ ] Relevant integration, regression, browser, and security checks were run, or marked NOT VERIFIED with reasons.
- [ ] Unresolved failures, risks, and exceptions are disclosed to the developer/reviewer.
- [ ] Important requirements, decisions, and validation evidence are preserved in the PR or another approved persistent record before handoff.

**Handoff state:** IN_PROGRESS | BLOCKED | READY_FOR_DEV_VALIDATION | READY_FOR_REVIEW (see workflow)
**Evidence / PR reference:** <link or reference; do not invent>
**Next action:** <review, missing verification, or approved subsequent phase>

---

**Rule:** Completing checkboxes is not proof of correctness. A task is complete only when its defined outcome has been verified, and work must not proceed beyond an unapproved gate.
