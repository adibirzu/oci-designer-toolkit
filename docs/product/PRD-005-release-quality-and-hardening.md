# PRD-005 — Release Quality and Hardening

**Status:** Active
**Portfolio:** [Product Portfolio](PORTFOLIO.md)

## Problem and goals

The product already has security, static build, plan-safety, and observability
foundations, but release confidence needs explicit asset checks, interaction tests,
reviewable upstream updates, strict source hygiene, and less brittle UI plumbing.
The goal is to catch failures before release without mutating OCI or creating noise
from generated code.

## Users, non-goals, and public contracts

Release maintainers, contributors, and architecture users rely on these guarantees.
This PRD does not redefine product features, perform OCI changes, or hand-edit generated
outputs. Its public contracts are a valid Landing Zone engine asset, stable
command-center state that does not alter a design, reviewable pinned upstream inputs,
and deterministic generated resource surfaces.

## Functional requirements

Build/development verification must reject missing or HTML-served WASM; E2E tests must
protect command-center interaction invariants; upstream resolution must be separable
from vendoring; strict checks must exclude generated noise; and Menu/codegen seams must
have clear, small, typed contracts.

## Shared constraints

Use synthetic fixtures only; no secrets, OCIDs, IPs, or tenancy mutations. Preserve the
pinned Landing Zone vendor workflow for CI. Generated output must be reproducible and
reviewed, not hand-maintained. Existing verified Wave-5 work remains closed, including
the benchmark-backed decline of W5-E3.

## Rollout, dependencies, and acceptance

Deliver TRUST-004 before TRUST-005, HARD-001 before HARD-002, and TRUST-002 before
MAINT-001. MAINT-002 depends on the existing drift gate. The issue briefs below define
their test-level acceptance; collectively, release acceptance requires the scoped
checks, static Pages build, relevant Playwright coverage, audit, and redaction scan to
pass without an OCI tenancy mutation.

## Issue briefs

### TRUST-004

**Metadata:** `portfolio`, `prd:005`, `agent:luna`, `difficulty:s`, `area:landing-zone`,
`area:build`, `status:ready`. **Priority:** P1. **Dependencies:** none. **Exclusive
ownership:** WASM static/dev verification and tests. **Non-goals:** changing Jsonnet
evaluation semantics or vendoring a new upstream revision.

**Sequence:** characterize source, desktop public, static-build, renderer, and worker
candidate paths; assert `libjsonnet.wasm` is copied; inspect its magic header; assert
served MIME/binary response in dev/static verification; make a missing file or HTML
fallback fail deterministically.

**Acceptance/failure:** absent, HTML, or wrong-header assets fail before release and
valid assets work from renderer and worker candidates. Run focused tests and static
Pages build. Failure blocks release rather than silently falling back; rollback removes
only the gate after restoring prior build behaviour.

### TRUST-005

**Metadata:** `portfolio`, `prd:005`, `agent:luna`, `difficulty:s`, `area:e2e`,
`area:canvas`, `status:ready`. **Priority:** P1. **Depends on:** TRUST-004 build fixture.
**Exclusive ownership:** command-center Playwright specifications and test helpers.
**Non-goals:** command-center feature changes or model/layout changes.

**Sequence:** add desktop and mobile first-screen fixtures; assert visibility and
keyboard accessibility; drag, collapse, and reset the panel; assert bounds/non-overlap;
compare canvas coordinates and document model before/after interaction.

**Acceptance/failure:** interaction state is preserved and panel movement never mutates
canvas coordinates or design data. Run focused Playwright plus relevant static build.
Flaky selectors must be fixed at the test seam, not hidden with retries; rollback is
test/helper-only.

### HARD-001

**Metadata:** `portfolio`, `prd:005`, `agent:luna`, `difficulty:s`,
`area:supply-chain`, `status:ready`. **Priority:** P1. **Dependencies:** none.
**Exclusive ownership:** `setup-lz` command interface and tests. **Non-goals:** changing
pinned CI setup or automatically accepting upstream content.

**Sequence:** split latest lookup into a read-only resolver that prints a SHA and
reviewable diff/status, and a separate vendoring command requiring an explicit pinned
SHA; update help/tests; reject missing or unreviewed pin input.

**Acceptance/failure:** no one command fetches, vendors, and generates an unreviewed
revision. Test command parsing and pin preservation; run the existing pinned setup
check. Resolver/network failure leaves manifests and vendored content unchanged.

### HARD-002

**Metadata:** `portfolio`, `prd:005`, `agent:terra`, `difficulty:m`, `area:typescript`,
`area:build`, `status:ready`. **Priority:** P2. **Depends on:** HARD-001 documentation.
**Exclusive ownership:** React strict compiler/lint configuration, legitimate fixes,
generated ignores, and regeneration documentation. **Non-goals:** suppressing real
findings or changing generated output manually.

**Sequence:** enable unused local/parameter checks; classify and fix legitimate findings;
exclude generated artifacts from lint; document deterministic generation commands and
their verification; add a small configuration test/check if feasible.

**Acceptance/failure:** strict checks pass, generated files are not lint noise, and a
maintainer can reproduce generation. Run scoped typecheck/lint/build and drift gate.
A generated-file finding requires an upstream generator fix, not a local suppression.

### MAINT-001

**Metadata:** `portfolio`, `prd:005`, `agent:terra`, `difficulty:m`, `area:menu`,
`area:maintainability`, `status:ready`. **Priority:** P2. **Depends on:** TRUST-002.
**Exclusive ownership:** Menu context type, handlers, and Menu tests. **Non-goals:** UI
feature changes or changing file-operation behaviour.

**Sequence:** characterize existing actions; define one immutable typed context snapshot;
convert handlers one action at a time; eliminate positional fan-out; retain adapter
boundaries for platform APIs; update round-trip tests as each action moves.

**Acceptance/failure:** each handler accepts no more than two arguments and existing
actions are behaviorally identical. Run focused Menu tests and react typecheck. A failed
migration reverts the individual handler to its prior adapter without changing state.

### MAINT-002

**Metadata:** `portfolio`, `prd:005`, `agent:model`, `difficulty:l`, `area:codegen`,
`area:export`, `status:ready`. **Priority:** P2. **Dependencies:** codegen drift gate.
**Exclusive ownership:** generator templates, canonical resource index, and all index
consumers. **Non-goals:** manual duplicate-index cleanup or resource-catalog expansion.

**Sequence:** inventory index bodies across Terraform, Markdown, Excel, and import;
define one generator-owned canonical index; emit it once; re-export/import it in each
consumer; delete duplicate generated bodies through generator output; add deterministic
generation and consumer compilation tests.

**Acceptance/failure:** duplicate index bodies disappear, outputs are deterministic,
and codegen drift CI remains green. A consumer incompatibility blocks the change and
rolls back as one generated set.
