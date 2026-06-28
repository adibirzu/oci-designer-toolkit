# PRD-001 — Architecture Agent

**Status:** Implemented
**Portfolio:** [Product Portfolio](PORTFOLIO.md)
**Evidence:** [remediation ledger](../../SHARED_TASK_NOTES.remediation.md)

## Problem and users

Architecture authors need a safe way to turn natural-language intent into an editable
OCI design without treating generated text as trusted infrastructure. The users are
cloud architects creating a starting design, reviewers assessing its relationships,
and operators handing a design to Terraform or Resource Manager.

## Goals

- Produce a validated JSON design plan from natural-language requests and optional
  OCI GenAI providers.
- Let users inspect and edit the resulting architecture before any export or plan.
- Preserve explicit safety constraints: input boundary validation, HTTPS-or-loopback
  GenAI endpoints, no credential disclosure, and no automatic OCI mutation.

## Non-goals

- Autonomous apply or production provisioning.
- Treating an LLM response as authoritative OCI configuration.
- Replacing the typed model, validator, or export pipeline.

## Functional and public contracts

The agent accepts a user request and configuration, returns structured plan/status
data, validates it through the existing design model, and opens an editable canvas
document. Invalid, incomplete, or unsafe responses remain reviewable errors and do
not replace the active document. Provider endpoints are HTTPS unless explicitly
loopback; keys remain local configuration.

## Dependencies and linked tasks

This implemented capability depends on the typed design model, validator, facade
boundary, and Resource Manager plan-review contract. Its completed delivery evidence is
linked from [PRD-002](PRD-002-relationship-aware-artifacts.md) and the remediation
ledger; it has no open implementation card of its own.

## UX, security, rollout, and acceptance

The UI distinguishes generation, validation, and placement; it exposes actionable
errors rather than raw provider messages. Requests are bounded and observable without
logging design JSON, credentials, OCIDs, or topology. The shipped implementation was
rolled out behind the existing agent surface, with relation/readiness, Discovery, and
Resource Manager safeguards added in the AAG remediation batches.

Acceptance evidence includes validated JSON-plan tests, endpoint safety tests,
editable-canvas behavior, OCI GenAI backend bridge coverage, and the plan-before-apply
gate recorded in the remediation ledger. Future changes that alter these contracts
require a PRD amendment and focused regression tests.
