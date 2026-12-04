# Implementation Validation — <feature title>

> **Work ID:** <same ID as spec.md / plan.md / tasks.md>
> **SDD level:** Simple | Standard | Critical
> **Execution mode:** Delegated | Guided | Manual (or per-task for mixed work)
> **Requirement source:** <work item, issue, or request reference>
> **Specification:** <approved spec path/link, if applicable>
> **Pull request:** <PR link or pending>
> **Commit / branch:** <commit SHA or branch>
> **Environment:** <local / CI / AWS DEV / PROD and relevant configuration, no secrets>
> **Validated by:** <developer, agent, CI job, or reviewer>
> **Last updated:** <YYYY-MM-DD>
> **Status:** In Progress | Blocked | Ready for Review | Rejected

<!--
AGENT GUIDANCE — Remove this comment from the completed report if desired.
- Read AGENTS.md, docs/sdd/constitution.md, docs/sdd/workflow.md, and the approved spec/plan/tasks where present.
- For Simple work, prefer a concise PR testing section; a separate validation.md is optional.
- Report only checks actually executed. Use PASS, FAIL, or NOT VERIFIED. Never infer PASS from code review, intent, or an agent's claims.
- Use exact repository commands and real observations; distinguish local runs, CI results, and manual verification.
- Link to CI runs or artifacts for detailed evidence; do not paste raw logs, tokens, credentials, personal data, or sensitive payloads.
- Every applicable requirement/acceptance scenario must have an observed result, test evidence, or an explicit gap.
- Do not downgrade a failure, remove failing tests, or mark a gate passed just to complete the workflow.
- Keep this report short: omit nonapplicable sections and placeholder rows.
-->

## 1. Change under test

**Approved outcome:** <one or two sentences describing the expected behavior>

**Scope tested:** <areas, components, services, and boundaries actually exercised>

**Out of scope / not tested:** <known exclusions or untested dependencies>

## 2. Verification results

| Check | Execution / evidence | Result | Notes |
| --- | --- | --- | --- |
| Build / type checking | `<actual command>` / <CI run> | PASS / FAIL / NOT VERIFIED | <brief outcome or reason not run> |
| Existing applicable unit tests | `<actual command>` / <CI run> | PASS / FAIL / NOT VERIFIED | <suite/summary> |
| New or updated unit tests (if applicable) | <test names and run reference> | PASS / FAIL / NOT VERIFIED | <cases covered or why not applicable> |
| API / integration tests (if applicable) | <command or authorized procedure> | PASS / FAIL / NOT VERIFIED | <contract/response summary> |
| UI / browser / E2E tests (if applicable) | <automated test or manual browser steps> | PASS / FAIL / NOT VERIFIED | <observable result> |
| Security / permissions checks (risk-based) | <check performed / evidence> | PASS / FAIL / NOT VERIFIED | <no sensitive data> |
| Relevant regression checks | <test or manual scenario> | PASS / FAIL / NOT VERIFIED | <behavior preserved> |

<!-- Replace or remove example rows as appropriate. Not applicable checks may be omitted or explicitly labeled N/A outside the status column. -->

## 3. Requirements and acceptance traceability

| Requirement / scenario | Verification performed | Result | Evidence / gap |
| --- | --- | --- | --- |
| RF-01 / AC-01 | <test name, command, or user-visible check> | PASS / FAIL / NOT VERIFIED | <test/CI/PR link, observed result, or reason> |
| RF-02 / AC-02 | <test or validation step> | PASS / FAIL / NOT VERIFIED | <test/CI/PR link, observed result, or reason> |

<!-- Include all applicable RFs and acceptance scenarios from the approved spec; for Simple work use the acceptance criteria in the work item/PR. -->

## 4. Failures, blockers, and residual risks

| Item | Impact | Action / disposition | Owner or reference |
| --- | --- | --- | --- |
| <failed check, unverified scenario, or remaining risk> | <user impact, security, regression, or release risk> | <fix planned, retest needed, or authorized exception> | <owner / link> |

**Evidence by environment:** <local / AWS DEV / PROD; actual execution or NOT VERIFIED; omit non-applicable>

**Known limitations:** <none identified, or explain accurately>

**Retesting required:** <none, or exact checks required after changes>

For Critical changes, record both approval references, relevant rollback/recovery verification and security review. Distinguish local, AWS DEV and PROD evidence; list developer-owned actions and checks pending until deployment. Never claim these took place without evidence.

## 5. Gate readiness and handoff

- [ ] Expected behavior was checked against the approved requirements or work-item acceptance criteria.
- [ ] Required build and applicable existing unit-test gates passed, or an explicit authorized exception is recorded.
- [ ] New/changed testable logic has appropriate unit tests, or the testing gap is disclosed and reviewed.
- [ ] Risk-based integration, UI, security, and regression checks were completed or marked NOT VERIFIED with reasons.
- [ ] No known blocking failure is omitted from the report.
- [ ] Evidence and material decisions are summarized in the PR or other approved persistent record.
- [ ] Relevant reviewers/approvers are identified; the agent has not self-approved the release.

**Verification verdict:** PASS | FAIL | NOT VERIFIED
**Current gate / state:** READY_FOR_DEV_VALIDATION | READY_FOR_REVIEW | BLOCKED | RELEASE_READY (separate release authorization)
**Recommendation:** Ready for next gate | Blocked | Requires Authorized Exception
**Open items / exception reference:** <links, owners, or none>
**Next action:** <specific review, test, fix, or promotion step>

---

**Rule:** A successful build is not evidence that every requirement works. Report only validated outcomes, and keep detailed CI artifacts outside the source repository unless policy explicitly requires them.
