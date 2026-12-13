# PRD-003 — Trustworthy Intake and Artifacts

**Status:** Active
**Portfolio:** [Product Portfolio](PORTFOLIO.md)

## Problem and users

Importing an architecture and exporting an executable artifact are the product's
highest-trust paths. Architects need source-specific, understandable intake. Reviewers
need accurate Terraform and Resource Manager plan state. Operators need exports that
are syntactically correct and never progress from a stale plan to apply.

## Goals and non-goals

Goals: confidence-preserving import, correct Terraform/Resource Manager artifacts,
round-trip coverage, clear source selection, and shared current-plan review. Non-goals:
OCI apply in tests, silently replacing an active document, post-processing broken HCL
strings, or introducing a second Resource Manager job model.

## Public contracts and constraints

Import is source-specific: existing design, Terraform, Landing Zone JSON, and draw.io
have distinct validation and picker semantics. An invalid source cannot alter the
active document. A valid source first yields a preview/count and then an explicit
canvas placement. Resource Manager PLAN jobs have one shared reference with freshness
state; stale plans visibly block apply. Export remains model-derived and plan-before-
apply is mandatory.

## Functional requirements

The product must parse each supported source through its corresponding adapter, expose
validation and a resource-count preview before placement, and produce Terraform,
Resource Manager JSON, and Markdown from the resulting document. It must preserve an
existing document on every intake failure and resolve a Resource Manager plan through
one shared, freshness-aware review reference.

## UX and security constraints

Picker affordances must match the source being selected; disabled and empty states must
explain what is expected. Error messages identify source and validation context without
leaking sensitive values. No tests or workflow in this PRD performs an OCI apply.

## Rollout and dependencies

Ship the Wave 1 order in [the portfolio](PORTFOLIO.md): TRUST-001, TRUST-002,
TRUST-003, then TRUST-006. Existing shared plan review and current plan safety work is
the baseline; each task must preserve it.

## Acceptance criteria

The release criteria are the union of the issue-brief acceptance criteria below: valid
semantic Terraform/RM output, tested source-to-artifact round trips, explicit intake
preview and failure states, and current-plan-only review/open behaviour.

## Issue briefs

### TRUST-001

**Metadata:** `portfolio`, `prd:003`, `agent:model`, `difficulty:l`, `area:export`,
`area:resource-manager`, `status:ready`. **Priority:** P0. **Dependencies:** none.
**Exclusive ownership:** DRG route-distribution model/export translation plus its
golden fixtures. **Non-goals:** string patching after HCL generation, unrelated schema
regeneration, and OCI apply.

**Sequence:** create the smallest design fixture reproducing the invalid criterion;
write failing HCL and Resource Manager JSON package goldens; trace the criterion from
the typed model through schema/codegen/export; correct the semantic translation at
that source; regenerate only required outputs; prove existing valid exports unchanged.

**Acceptance/tests/failure:** the regression fixture emits valid criterion syntax in
Terraform and Resource Manager packaging, while existing goldens remain byte-stable or
intentionally updated with review. Run focused export/package tests, scoped model/export
builds, and redaction scan. Never perform OCI apply. If translation is ambiguous,
preserve the prior artifact, fail validation with resource/path context, and stop rather
than emitting a guessed criterion; rollback is the isolated translation change.

### TRUST-002

**Metadata:** `portfolio`, `prd:003`, `agent:terra`, `difficulty:m`, `area:import`,
`area:export`, `area:menu`, `status:ready`. **Priority:** P0. **Dependencies:** none.
**Exclusive ownership:** new I/O fixtures and their import/export/Menu tests.
**Non-goals:** changing import semantics or reworking Menu internals (MAINT-001).

**Sequence:** add minimal VCN/subnet Terraform, LZ JSON, and design-file fixtures;
write tests from each source into `OcdDesign`; export that document to Terraform,
Resource Manager JSON, and Markdown; mock Menu file operations and assert document
transitions plus actionable failure messages. Keep fixtures synthetic and minimal.

**Acceptance/tests/failure:** all critical file paths have unit/integration coverage;
failure leaves the current document unchanged and names the source/validation error.
Run package tests and react/import/export scoped builds. Rollback is test-only removal
or restoration of the prior Menu behaviour—no compatibility break is accepted.

### TRUST-003

**Metadata:** `portfolio`, `prd:003`, `agent:terra`, `difficulty:m`, `area:intake`,
`area:ux`, `status:ready`. **Priority:** P1. **Depends on:** TRUST-002 fixtures.
**Exclusive ownership:** source-selection UI, picker filters, intake validation and
preview. **Non-goals:** new parsers or changes to exporter semantics.

**Sequence:** map existing entry points; separate flows for design, Terraform, LZ JSON,
and draw.io; apply matching picker filters; validate before document creation; compute a
resource-count preview; require confirmation before placement; define disabled and empty
states; reuse the tested import adapters rather than parallel parsing.

**Acceptance/tests/failure:** Terraform is never labeled or filtered as an OKIT-only
import; malformed/empty input cannot silently change the active document; previews and
errors are source-specific. Add component tests and targeted interaction coverage, then
run react build/typecheck. Failure retains the active document and returns to source
selection; rollback removes only the new affordance routing.

### TRUST-006

**Metadata:** `portfolio`, `prd:003`, `agent:terra`, `difficulty:m`,
`area:resource-manager`, `area:discovery`, `status:ready`. **Priority:** P1.
**Dependencies:** existing shared plan review contract. **Exclusive ownership:** plan
reference adapter and Discovery/Resource Manager view wiring. **Non-goals:** duplicated
job polling/model, changing apply authorization, or OCI mutation in tests.

**Sequence:** identify the existing plan-review reference and freshness calculation;
make Discovery publish that reference with request context; have both views consume the
same reference; render current/stale/unknown state and preserve navigation; cover
creation, resume, stale, and unavailable-plan transitions.

**Acceptance/tests/failure:** a Discovery-created PLAN opens the Resource Manager
review surface; stale plans are visibly blocked; current plans open from both views;
there is one job model. Run focused react/facade tests and scoped builds. On missing or
stale data, show review-unavailable/blocking state and do not offer apply; rollback is
the new handoff adapter only.
