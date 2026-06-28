# PRD-002 — Relationship-Aware Artifacts

**Status:** Implemented with active follow-up CANVAS-001
**Portfolio:** [Product Portfolio](PORTFOLIO.md)

## Problem, users, goals, and non-goals

Designs must retain meaningful resource relationships through canvas editing,
readiness assessment, JSON artifact generation, Terraform export, and Resource
Manager planning. Architects and reviewers need a graph they can inspect; operators
need exports that preserve relation semantics. This PRD does not add autonomous apply
or infer missing topology silently.

## Product contract

The canonical design model is the source of relation and readiness information.
Generated JSON, Terraform, Markdown, and Resource Manager artifacts derive from that
model. A Resource Manager apply remains unavailable until a current successful PLAN is
available for review. A visual interaction must never mutate the design merely to move
or resize UI chrome.

## Functional requirements

The system must calculate relationship/readiness views from the canonical model, retain
those semantics in JSON and all supported artifact formats, and present one current
plan-review state to every applicable surface. Canvas edits must return new document
state and preserve the meaning of resource references.

## UX and security constraints

Relations are inspectable and labeled without duplicate or misleading edges. Readiness
states must make unresolved references visible. Export and plan results must be
reviewed before their next stage. No export flow performs an OCI apply by default.

## Rollout and dependencies

Relation overlay, inspection, readiness, shared plan review, recent-plan history, and
plan-before-apply work are implemented in the AAG batches documented in the
[remediation ledger](../../SHARED_TASK_NOTES.remediation.md). CANVAS-001 is the only
open contract refinement below.

## Acceptance criteria and linked task

The implemented baseline is accepted when relation/readiness tests, generated-artifact
tests, and plan-before-apply tests remain green. The active linked task is
[CANVAS-001](#canvas-001), whose acceptance criteria refine detachment without
weakening the baseline.

## CANVAS-001

**Issue metadata:** `portfolio`, `prd:002`, `agent:model`, `difficulty:l`,
`area:canvas`, `area:model`, `status:ready`. **Priority:** P2. **Exclusive ownership:**
the typed relation/detachment helper, its resource-model specializations, and focused
tests; coordinate before changing generic drag plumbing. **Non-goals:** blanket
clearing of `*Id` fields, new resource types, or changing plan semantics.

**Implementation sequence:**

1. Characterize drag-out behaviour for supported containers and identify each parent
   field's semantic role from the generated/model resource contract.
2. Introduce an immutable, typed detach policy that returns either a supported updated
   resource or an explicit unsupported result; dispatch by resource type.
3. Route canvas drag-out through that policy, preserving unrelated references.
4. Recompute relation/readiness output from the returned design and document any
   intentionally unsupported type.

**Tests and acceptance:** write failing per-type detach tests first; cover supported,
unsupported, and non-parent `*Id` preservation cases; run model/react scoped builds
and relation/readiness tests. Supported resources detach correctly, unsupported cases
remain explicit, and generated relation/readiness output stays consistent. On failure,
retain the pre-drag design and surface a non-destructive message; rollback is removal
of the dispatch integration while keeping the policy tests.
