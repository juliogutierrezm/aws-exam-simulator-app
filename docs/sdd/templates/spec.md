# Feature Specification — <short title>

> **Work ID:** <ticket/issue/reference or local ID>
> **Source:** <link or description of the original request>
> **SDD level:** Standard | Critical
> **Execution mode:** Delegated | Guided | Manual (or per-task for mixed work)
> **Status:** Draft | In Review | Approved
> **Owner:** <responsible developer/team>
> **Approval reference:** <review link/person/date; required for Critical>
> **Last updated:** <YYYY-MM-DD>

<!--
AGENT GUIDANCE — Remove this comment from the completed specification if desired.
- Use this template for Standard/Critical work. Simple work usually needs only concise acceptance criteria in the work item/PR.
- Read AGENTS.md, docs/sdd/constitution.md, docs/sdd/workflow.md, and relevant docs/architecture/ first.
- Describe WHAT the system must do and WHY; reserve HOW, internal filenames, and implementation design for plan.md.
- Base all statements on the request and verified context. Mark missing information as OPEN; never invent business rules.
- Ask focused questions about blocking ambiguity. Do not modify application code during specification.
- Keep the spec concise and testable; delete optional sections that do not apply.
- Never include secrets, personal data, or sensitive tokens.
-->

## 1. Problem and outcome

**Problem:** <What is wrong or missing today?>

**Desired outcome:** <What should be different and why does it matter?>

**Users / actors:** <Who or what is affected?>

## 2. Scope

**In scope**
- <Behavior or capability included in this change>

**Out of scope**
- <Explicitly excluded behavior to prevent scope creep>

**Constraints / dependencies** (if applicable)
- <Business, compatibility, external integration, accessibility, or regulatory constraint>

## 3. User stories (if useful)

- **US-01:** As a <role>, I want <capability>, so that <outcome>.

## 4. Functional requirements

Use precise, observable language. Prefer EARS patterns (`WHEN`, `IF`, `WHILE`, `THE SYSTEM SHALL`). Give each requirement a stable ID.

- **RF-01 — <short label>:** WHEN <trigger>, THE SYSTEM SHALL <observable result>.
- **RF-02 — <short label>:** IF <error or exceptional condition>, THEN THE SYSTEM SHALL <observable response>.
- **RF-03 — <short label>:** WHILE <relevant state>, THE SYSTEM SHALL <required behavior>.

<!-- Add only necessary requirements. Do not preserve example RFs that do not apply. -->

## 5. Acceptance scenarios

Each scenario must map to one or more RFs and describe an observable outcome; avoid prescribing implementation details.

| Scenario | RF(s) | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-01 | RF-01 | <starting state> | <action/event> | <expected result> |
| AC-02 | RF-02 | <error/edge-case state> | <action/event> | <expected behavior> |

## 6. Non-functional requirements (only if applicable)

- **NFR-01:** <Measurable performance, accessibility, reliability, security, privacy, or compatibility expectation>.

## 7. Edge cases and failure behavior

- <Missing, invalid, duplicated, expired, or conflicting input — expected behavior>
- <Permission, user/ownership boundary, connection failure, or concurrency case — if applicable>

## 8. Open questions and assumptions

| Item | Question or assumption | Owner | Status / resolution |
| --- | --- | --- | --- |
| Q-01 | <Material uncertainty> | <person/team> | Open |

Do not mark this specification **Approved** while material questions remain unresolved. Record agreed resolutions in the relevant requirements before approval.

## 9. Approval and implementation readiness

- [ ] Requested behavior and boundaries are understood.
- [ ] Requirements are testable and acceptance scenarios cover core and failure paths.
- [ ] Applicable security, privacy, and compatibility constraints are identified.
- [ ] Material questions are resolved; the responsible person approves the scope.
- [ ] For Critical work, functional approval is recorded in a persistent, shared location.

**Decision:** Draft | Changes Requested | Approved
**Approved revision / date / functional approver:** <persistent reference for Critical>
**Approval evidence:** <link to work item, review, or other persistent record; not an AI-generated claim>

---

**Next phase:** Prepare `plan.md` and `tasks.md`. Critical work requires recorded functional approval before technical approval; Standard may review scope and plan together. No code until implementation authorization.
