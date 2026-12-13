# PRD-004 — OCI Service Catalog

**Status:** Active
**Portfolio:** [Product Portfolio](PORTFOLIO.md)

## Problem, users, and goals

The OCI provider schema is broader than the editable product catalog. Architects need
a predictable set of useful resources, while maintainers need safe code generation
that does not create empty, collision-prone, or non-editable resources. This PRD makes
selection repeatable before it makes the catalog larger.

## Non-goals and contract

This is not blind provider-schema ingestion, a promise of complete OCI coverage, or a
reason to bypass generated-code verification. The checked-in map remains a curated
allow-list. Every admitted resource must have usable editable properties and Terraform
import/export coverage; generated surfaces are deterministic and derived from the
canonical schema/map.

## Functional requirements

The catalog pipeline must compare provider schema coverage to the curated map,
deterministically rank gaps, and generate all admitted resource surfaces from one
curated source. It must refuse attributes or blocks that cannot be made editable or
that collide with generated/base contracts.

## UX and security constraints

Admitted resources must expose usable editable properties; a type that merely appears
in an export is not catalog support. The pipeline consumes only checked-in/provider
schema inputs and must not embed credentials, tenancy data, or topology values in
reports, tests, or generated output.

## Dependencies and acceptance

CAT-001 provides the deterministic selection evidence required by CAT-002. Acceptance
is a reproducible checked-in gap report, deterministic generation, clean scoped model,
import, export, property, and validator builds, and import/export coverage for each
admitted resource. The linked tasks are [CAT-001](#cat-001) and [CAT-002](#cat-002).

## Rollout and task briefs

### CAT-001

**Metadata:** `portfolio`, `prd:004`, `agent:luna`, `difficulty:s`, `area:codegen`,
`area:catalog`, `status:ready`. **Priority:** P2. **Dependencies:** none. **Exclusive
ownership:** gap-report generator, report output, and ranking tests. **Non-goals:**
curating resources or regenerating product surfaces.

**Sequence:** load the provider schema and `OciResourceMap`; compute missing resource
types; rank by Discovery/landing-zone relevance, import/export demand, dependency
utility, then Terraform type name; emit a checked-in report; test stable ordering and
known inclusions/exclusions.

**Acceptance/failure:** repeated runs on the same inputs produce the same report and
the next curation batch is reproducible. Run codegen/report tests and a scoped build.
If schema data is absent or malformed, fail with a source path and do not update the
report; rollback removes the report generation only.

### CAT-002

**Metadata:** `portfolio`, `prd:004`, `agent:model`, `difficulty:l`, `area:codegen`,
`area:model`, `status:ready`. **Priority:** P2. **Depends on:** CAT-001. **Exclusive
ownership:** bounded map/schema curation batch and regenerated model/import/export/
property/validator outputs. **Non-goals:** uncapped catalog expansion or manual edits to
generated files.

**Sequence:** select the top-ranked bounded batch; verify provider-schema presence;
curate editable attributes and relationship FKs; reject empty/collision-prone blocks;
run canonical generation; add catalog guards for every admitted resource; review the
generated diff as one unit.

**Acceptance/failure:** every included resource has editable properties and
Terraform import/export coverage; scoped generated-code builds and drift checks pass;
outputs are deterministic. A collision or failed generator blocks the entire batch,
which is reverted as a batch rather than partially patched.
