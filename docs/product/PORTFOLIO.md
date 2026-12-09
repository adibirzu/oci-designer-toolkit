# Product Portfolio

**Version:** 1.0
**Updated:** 2026-12-09 (local `main` consolidation; remote push & GitHub issue closure await approval)
**Canonical specification:** this directory. GitHub Issues are the execution tracker when enabled.

## Operating rules

This portfolio turns validated product work into an executable backlog. A task is only
marked complete after its evidence and verification are recorded. It must not be
recreated as a new issue merely because the historical issue tracker is incomplete.

Agent tiers: **Luna** is an isolated, low-risk change; **Terra** is bounded
multi-module work; **Model** is semantic, generated-code, state-model, or
cross-cutting work. All active tasks inherit these quality gates:

1. Write the focused regression or characterization test first, then implement.
2. Run the owning package tests and relevant scoped TypeScript/build checks; never use
   the root desktop DMG build as a substitute for scoped verification.
3. Run the redaction scan. Do not add secrets, OCIDs, tenancy namespaces, or internal
   topology values. Do not mutate an OCI tenancy during verification.
4. Record the command output and failure/rollback behaviour in the issue before
   completion. Update this portfolio, its PRD, and the changelog only after verification.

## Issue-tracker state

Repository: `adibirzu/oci-designer-toolkit`. GitHub authentication and issue
reconciliation were checked on 2026-06-28. GitHub Issues were enabled, the repository
had no existing issues to close or relabel, and the active issue set below was then
published. The task briefs remain the canonical issue payloads.

Required labels for every new issue: `portfolio`, `prd:<id>`,
`agent:luna|terra|model`, `difficulty:s|m|l`, `area:*`, `status:ready`.

## Active roadmap

All 13 roadmap issues (`#6`–`#18`) plus `LZ-STUDIO-001` (`1c0232099`, canonical upstream OCI Landing Zone Studio iframe embed in Designer) are consolidated and locally verified on local `main`. Remote push, PRs, and GitHub issue updates await explicit approval.

| Wave | Task | Priority | PRD | Tier | Depends on | Status / issue |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | TRUST-001 Resource Manager route-distribution Terraform | P0 | [003](PRD-003-trustworthy-intake-and-artifacts.md) | Model | — | [#6](https://github.com/adibirzu/oci-designer-toolkit/issues/6) — Locally verified (`3f8d1c165`, `68e56cbe7`) |
| 1 | TRUST-002 Import/export and Menu round trips | P0 | [003](PRD-003-trustworthy-intake-and-artifacts.md) | Terra | — | [#7](https://github.com/adibirzu/oci-designer-toolkit/issues/7) — Locally verified (`abfeaa83a`) |
| 1 | TRUST-003 Guided architecture intake | P1 | [003](PRD-003-trustworthy-intake-and-artifacts.md) | Terra | TRUST-002 characterization fixtures | [#8](https://github.com/adibirzu/oci-designer-toolkit/issues/8) — Locally verified (`4ad57f1b0`) |
| 1 | TRUST-004 Landing Zone asset-health gate | P1 | [005](PRD-005-release-quality-and-hardening.md) | Luna | — | [#9](https://github.com/adibirzu/oci-designer-toolkit/issues/9) — Locally verified (`61850c71b`) |
| 1 | TRUST-005 Command-center E2E gates | P1 | [005](PRD-005-release-quality-and-hardening.md) | Luna | TRUST-004 static build fixture | [#10](https://github.com/adibirzu/oci-designer-toolkit/issues/10) — Locally verified (`bd3a9abb8`) |
| 1 | TRUST-006 Resource Manager plan-review handoff | P1 | [003](PRD-003-trustworthy-intake-and-artifacts.md) | Terra | current shared plan review contract | [#11](https://github.com/adibirzu/oci-designer-toolkit/issues/11) — Locally verified (`25fc4fce0`) |
| 2 | HARD-001 Safe `setup-lz` latest resolution | P1 | [005](PRD-005-release-quality-and-hardening.md) | Luna | — | [#12](https://github.com/adibirzu/oci-designer-toolkit/issues/12) — Locally verified (`5c437d917`) |
| 2 | HARD-002 Strict TypeScript and generated-file hygiene | P2 | [005](PRD-005-release-quality-and-hardening.md) | Terra | HARD-001 command documentation | [#13](https://github.com/adibirzu/oci-designer-toolkit/issues/13) — Locally verified (`a618666d3`) |
| 2 | MAINT-001 Menu context consolidation | P2 | [005](PRD-005-release-quality-and-hardening.md) | Terra | TRUST-002 Menu tests | [#14](https://github.com/adibirzu/oci-designer-toolkit/issues/14) — Locally verified (`a4c84233d`) |
| 2 | MAINT-002 Canonical generated resource index | P2 | [005](PRD-005-release-quality-and-hardening.md) | Model | codegen drift gate | [#15](https://github.com/adibirzu/oci-designer-toolkit/issues/15) — Locally verified (`fcfece0d4`) |
| 3 | CAT-001 Deterministic OCI catalog prioritization | P2 | [004](PRD-004-oci-service-catalog.md) | Luna | — | [#16](https://github.com/adibirzu/oci-designer-toolkit/issues/16) — Locally verified (`13b84a70f`) |
| 3 | CAT-002 OCI catalog curation batch one | P2 | [004](PRD-004-oci-service-catalog.md) | Model | CAT-001 | [#17](https://github.com/adibirzu/oci-designer-toolkit/issues/17) — Locally verified (`54854a1e4`) |
| 3 | CANVAS-001 Typed parent-detachment semantics | P2 | [002](PRD-002-relationship-aware-artifacts.md) | Model | relation/readiness contract | [#18](https://github.com/adibirzu/oci-designer-toolkit/issues/18) — Locally verified (`6e69b77c4`) |

### Delivery order and ownership

Wave 1 is parallel only across non-overlapping ownership: Model owns TRUST-001;
Terra performs TRUST-002, TRUST-003, and TRUST-006 in that order; Luna performs
TRUST-004 then TRUST-005. Later waves begin only after their explicit dependencies
and their corresponding Wave 1 evidence are complete.

## Historical traceability ledger

The task IDs below come from the 2026-06-10 portfolio review. “Implemented” means
the requirement was completed and verified; it is not a request to recreate work.

| Portfolio task | Disposition | Evidence |
| --- | --- | --- |
| T1–T9 | Implemented | [Remediation Batch 13](../PORTFOLIO_REVIEW_2026-06-10.md), [ledger](../../SHARED_TASK_NOTES.remediation.md) |
| T10 | Implemented: shared facade contract | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T11 | Implemented: typed static-backend degradation | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T12 | Implemented: Jsonnet worker offload | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T13 | Implemented: document deep identity | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T14 | Implemented: canvas render-cost foundation | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T15 | Implemented: renderer/web-server observability foundation | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T16 | Implemented: shared OCI backend service | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T17 | Implemented: query type-surface unblock | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T18 | Active as TRUST-002 | [PRD-003](PRD-003-trustworthy-intake-and-artifacts.md#trust-002) |
| T19 | Implemented: CI quality gates | [ledger entry](../../SHARED_TASK_NOTES.remediation.md) |
| T20 | Split: HARD-001 and HARD-002 active; previous URL-transform work completed | [PRD-005](PRD-005-release-quality-and-hardening.md) |
| Wave-5 cards | Implemented/resolved | [commit history](../../CHANGELOG.md), remediation ledger |
| W5-E3 | Intentionally declined | Benchmark evidence in commit `ca0c030f`; cloning did not justify a structural-sharing refactor |

Additional active follow-ups are intentionally represented by TRUST-001/003/004/006,
HARD-001/002, CAT-001/002, and MAINT-001/002 rather than as duplicate historical cards.

## Evidence index

- [Remediation ledger](../../SHARED_TASK_NOTES.remediation.md): verified work, commands,
  safety constraints, and current-worktree boundaries.
- [Original portfolio review](../PORTFOLIO_REVIEW_2026-06-10.md): original T1–T20
  problem statements and completed-task context.
- [Changelog](../../CHANGELOG.md): release-facing evidence.
- [A2 curation workflow](../../scripts/a2-curation-loop.sh): current catalog generation
  constraints and scoped verification commands.
