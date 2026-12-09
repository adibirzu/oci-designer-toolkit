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

### Canvas drag-out behavior

| OCI model parent | Detached references |
| --- | --- |
| VCN | `vcnId` on subnets, DHCP options, internet gateways, local peering gateways, NAT gateways, network security groups, route tables, security lists, and service gateways |
| Subnet | `subnetId` on Autonomous Databases, DB systems, and network load balancers. Bastions use `targetSubnetId`. Instances use `createVnicDetails.subnetId`. Load balancers use `subnetIds[0]` and keep later entries as associations. |
| DRG, Data Science project, and vault | `drgId` on DRG attachments, `projectId` on notebook sessions, and `vaultId` on keys and secrets |
| Load balancer, backend set, network security group, and instance | `loadBalancerId` on listeners and backend sets, `backendSetId` on backends, `networkSecurityGroupId` on security rules, and `instanceId` on volume attachments |

The table follows the OCI models' `getParentId` and `setParentId`
contracts. Dragging a resource onto empty canvas clears its supported model
parent and retains compartment membership. The canvas updates coordinates and
model references together, then derives relations and readiness from that design.

Compartment membership, provider relationships outside OCI, and model parent
links absent from the table are unsupported. The canvas retains the source
design and displays a message when it cannot detach a resource. General
frames and OCI visual groups with a separate model parent allow layout-only
drag-out. Their model references stay intact.
