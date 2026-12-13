# Handoff — OCI Designer Toolkit PRD roadmap + LZ Studio embed

Updated: 2026-12-12 00:15 EET (Claude Code, OracleDeveloper bot session)

## Where the work lives

- Worktree: `~/orca/workspaces/oci-designer-toolkit-fork/prd-base`, local branch `main`
  (no upstream yet). Base: `origin/master` `82147d845`.
- Main checkout `~/dev/oci-designer-toolkit-fork` (`feature/azure-gcp-stencils-aws-more`,
  1,622 unstaged deletions) — deliberately untouched. Do not clean without owner OK.
- Orca run `run_c5ac9553ee52` is finished; per-task worktrees were consolidated and removed.

## Roadmap (all 13 issues + LZ-STUDIO-001), commits on `main`

| Task | Issue | Commit(s) |
|---|---|---|
| TRUST-001 DRG route-distribution TF | #6 | `3f8d1c165`, `68e56cbe7` |
| TRUST-004 LZ WASM asset-health gate | #9 | `61850c71b` |
| RM export dialog sync-error fix | — | `04aa74dcb` |
| LZ-STUDIO-001 embed upstream OCI Landing Zone Studio | — | `1c0232099` |
| TRUST-002 import/export + Menu round trips | #7 | `abfeaa83a` |
| HARD-001 safe `setup-lz` latest resolution | #12 | `5c437d917` |
| HARD-002 strict TS + generated-file hygiene | #13 | `a618666d3` |
| TRUST-006 Discovery→RM plan-review handoff | #11 | `25fc4fce0` |
| TRUST-003 guided architecture intake | #8 | `4ad57f1b0` |
| CAT-001 catalog gap report | #16 | `13b84a70f` |
| TRUST-005 command-center Playwright gates | #10 | `bd3a9abb8` |
| MAINT-001 typed `OcdMenuContext` | #14 | `a4c84233d` |
| CANVAS-001 typed parent detachment | #18 | `6e69b77c4` |
| MAINT-002 canonical resource index | #15 | `fcfece0d4` |
| CAT-002 first 5-resource catalog batch | #17 | `54854a1e4` |
| Portfolio status update | — | `722b6f098` |

## Hardening after cross-family (Codex) review — 2026-12-11/12

| Commit | What |
|---|---|
| `b1842998a` | Restore metadata IP mangled by redaction in agent SSRF tests (baseline failure on master) |
| `cbbabd2c3` | Round 1: LZ import discard/filename, iframe sandbox, native File›Open, TF comments, template CIDRs, non-OCI detach, WASM validate, codegen index, RM drawer copy |
| `124381327` | Round 2: strip TF comments before import, codegen canonical ownership, real web discard prompt, Connected LZ replace guard, DRG network_details |
| `170fbfa1e` | Round 3: DRG `network_details.id`, monotonic TF names (no duplicate addresses), guard vs fresh compartment, codegen link re-verify, stale e2e specs refreshed |
| `bdc3629a4` | Round 4: DRG matches provider schema (no computed-only args, type default, external OCID literal), import reads `network_details.id`, guard counts unlaid-out resources, intake never binds basename save path, directory import root-module only |

| `d53b3df47` | Round 5: OKE cluster/node pool export `name` + `kubernetes_version = var.oke_kubernetes_version` (declared variable), Connected LZ starts unsaved, replace guard counts documentation/variables, wizard seed applied only on first open, layout for layout-less design imports |

Every fix was test-first (failing test seen before the change).

## Gate (locally verified on round-5 commit)

- `cd ocd && npx tsc -b ./packages/react/tsconfig.lib.json --force` ✓
- `cd ocd && npm test` ✓ react 742; query 24, core 12, import 9, export 46, model 101
- `cd ocd/packages/codegen-cli && npm test` ✓ 5; `node --test scripts/tests/*.test.mjs` ✓ 12
- `cd ocd && npm run build:pages` ✓
- Playwright `cd e2e && npx playwright test` ✓ 12 passed, 2 skipped by design (headless OE generation unavailable)
- `bash scripts/check-redaction.sh` ✓, gitleaks on every commit ✓ (pre-commit redaction hook also active)

Note: React tests consume compiled `@ocd/core`/`@ocd/model`/`@ocd/export`/`@ocd/import`;
after editing those packages run `npm run compile --workspace=packages/<pkg>` first.

## Status / next steps

1. Codex review round 6 (on `a368ccd5b`, 2026-12-12 02:2x) verified all round-5 fixes but returned
   BLOCK with 3 new highs. Loop stopped here per plan (6 rounds, 25 highs fixed; each round finds
   new edge cases in the same new features). NOT pushed, no PR. Owner decides next step.
   Open highs:
   - `OcdLzOke.ts:126` Connected LZ OKE export: `endpoint_config` lacks required `subnet_id`;
     node pool `node_shape = ""`. Re-applying overlay to a versioned cluster adds an unused
     `oke_kubernetes_version` variable.
   - `OcdDesigner.tsx:85` replace guard ignores common OCI tags (tag editor does not set modified).
   - `OcdLandingZone.tsx:101` clearing the seed on reopen: wizard form initialises from defaults
     before the provider hydrates the saved draft; Save draft can overwrite it.
2. Options: (a) fix these 3 + one more review round, (b) open a draft PR now with known issues
   listed, (c) split the Connected LZ starter out of this PR (most round-4..6 highs live there).
3. 2026-12-12 morning: owner picked (a). Terra fixed the 3 round-6 highs (uncommitted working tree:
   OcdLzOke.ts, OcdLzWizardContext.tsx, OcdCommonTags.tsx, OcdDesigner.tsx,
   OcdDesignerCommandCenter.ts + tests incl. new OcdLzWizardHydration.test.tsx). Local gate green:
   tsc 0; vitest react 746, core 12, model 101, export 46, import 9, query 24; build:pages 0;
   Playwright 12 passed / 2 skipped (build with `OCD_PAGES_BASE=/ npm run build:pages` first,
   default base is /oci-designer-toolkit/ and breaks e2e).
   Review round 7 (Sol): round-6 tags + wizard fixes accepted; BLOCK with 5 highs
   (verbatim: scratchpad codex-review7.md):
   - `OcdLzOke.ts:136` node pool still invalid: `node_source_details` lacks `image_id`,
     `source_type = ""`, `cni_type = ""`, `size = 0`.
   - `OcdLzOke.ts:132` literal version + overlay reapply keeps unused `oke_kubernetes_version`
     declaration (no default) → noninteractive plan needs input.
   - `OcdArchitectureTemplates.ts:580` Connected LZ IAM blueprint policies/tag namespace export
     `display_name`, omit required `name`.
   - `OciConsoleHistory.ts:87` external `instance_id` OCID turns into a comment on re-export.
   - `scripts/setup_landing_zone.mjs:263` `setup-lz --ref <sha>` header still credits manifest SHA.
   3 of 5 are the Connected LZ starter. Owner decides: split Connected LZ out (c) and fix the
   other 2, keep iterating, or draft PR.
4. After merge: comment/close issues #6–#18.

## Round 9/10 — 2026-12-12

- Sol round 9 confirmed the round-8 fixes (external OCID lists/nested blocks; `--ref` kept in the
  regeneration command). New: plain `npm run generate-lz-jsonnet` after `setup-lz --ref` credited
  the manifest pin. Fixed: setup-lz writes `oe/gen/.upstream-ref` (git-ignored, beside the vendored
  sources); the generator uses it when no `--ref` is passed and refuses a mismatching `--ref`.
  Test-first (2 red → 16/16 scripts green).
- Sol round 10: marker could be missing or race with copy; Capacity Topology (new on this branch)
  inherited the literal-AD export bug. Fixed: the generator now requires the marker (fails with a
  setup-lz hint when absent, rejects a mismatching `--ref`); setup-lz stages sources + marker and
  swaps the directory with one rename. Availability domains: exporter maps only numeric indexes to
  `local.ad-N_name`, quotes literal AD names, emits a TODO comment when a required AD is unset;
  importer maps `local.ad-N_name` back to `N`. Generic fix, so it also closes the master-era bug for
  every AD resource. Test-first (import 2 red → 9/9; scripts 1 red → 18/18).
- Sol round 11: (1) generator now re-reads the marker after collecting sources and fails if a
  concurrent setup-lz swapped revisions; (2) `resolveLocal` lets a user-declared `ad-N_name` local win,
  mapping to the AD index only for the exporter's own local (undeclared, or the parsed
  `element(data...availability_domains, N).name`); (3) codegen locked-resource data sources: English
  plural (`topologies`, `histories`, `addresses`; was a blanket `s`, wrong for ~28 resources on master
  too) and `user_id` parent for `oci_identity_customer_secret_key`. Generated exporters are git-ignored
  and rebuilt from codegen, so the generator change is the shipped fix. Test-first (codegen 2 red → 7/7,
  import 1 red → 15/15, scripts 1 red → 19/19).
- Sol round 12 (BLOCK, verbatim: scratchpad codex-review12.md). Fixed: unresolved list references
  (`undefined` entries from refs declared in another file) crashed export after the OCID-list change;
  now skipped (test-first, import 16/16). Still open, owner to decide whether they block:
  - LZ provenance A→B→A interleaving of two concurrent setup-lz runs can still mislabel (needs a lock
    or content hash, not a marker).
  - `resolveLocal` still maps a declared `ad-N_name` whose value is `element(...)` over a named AD, or
    contains `availability_domains`, to the index from the local's name.
  - Locked Customer Secret Key: `user_id` emits the internal model UUID when the user is modeled;
    default split-identity export locks the key.
  - Locked Authentication Policy: provider has singular data source without `filter`.
  Pre-existing on origin/master (not blockers): `setup-lz --latest` mislabel; list-valued locals crash
  import (`.split()`); locked API Key emits `compartment_id` without `user_id`.

## PR — 2026-12-12

- Owner chose a draft PR with the round-12 open highs listed: https://github.com/adibirzu/oci-designer-toolkit/pull/19
  (branch `feat/OCD-840-prd-roadmap`, head `efe66418f` + this handoff note). Draft until the 4 open
  highs are fixed and a cross-family review returns SHIP. No merge without owner OK.
- CI note: GitHub Actions jobs may not start on this account until billing/spending limit is fixed
  (seen on orafuse #99).

## Known follow-ups (not blocking, out of scope)


- Discovery PLANs have no in-app apply path; drawer says review-only. Needs a designed
  handoff (touches apply authorization, a TRUST-006 non-goal).
- Command-center "Open Design" still uses guided intake (result is unsaved; Save prompts).
- Redaction-mangled IPs remain on `master` outside touched files (e.g. `OcdLzConfig.ts`
  `DEFAULT_HUB_VCN`, `LzngHubStep.tsx`, governance checks, parser test cases). Consider
  allow-listing well-known/RFC1918 addresses in the redaction tool and restoring them.
- Codegen canonical index must stay the Terraform consumer's own path (current scripts).
- Disk on this Mac is ~2.5 GiB free.

## Connected LZ split — 2026-12-12

The owner selected the split. Full Connected LZ starter work is preserved on
`feat/OCD-840-connected-lz-starter`; do not change that branch as part of this
work. The current `main` worktree removes the Connected LZ template, shortcut,
Connected-LZ-specific OKE overlay additions, the replacement guard (`designerReplaceNeedsConfirmation`,
`hasDesignNonCanvasWork`, `REPLACEMENT_ACTIVE_FILE`; Connected LZ was its only caller) and related
tests. These stay on the follow-up branch. Kept on `main`: common-tags modified flag, wizard draft
hydration, intake auto-layout.

The follow-up branch retains the three round-7 Connected LZ highs: incomplete
required OKE node pool source/CNI/size fields; an unused OKE version variable after
reapplying the overlay to a cluster with a literal version; and IAM blueprint
policies/tag namespace exporting `display_name` instead of required `name`.

The non-Connected-LZ fixes are implemented in this worktree, subject to the generator distinction below. Red logs are
`/private/tmp/oci-split-red-export.log` and `/private/tmp/oci-split-red-setup.log`.
The shared Terraform reference renderer now handles external OCIDs; the OCI
resource generator was rerun. `setup-lz` passes the checked-out SHA to the OE
source generator. Check the final gate logs and working tree before any handoff.

Local gate results for this split: core/model/export/import compile and React
`tsc -b` passed; package Vitest passed (React 741, query 24, core 12, import
10 including the round-trip, export 47, model 101); codegen-cli 5 and scripts 13
passed. Root-base Pages build passed. Playwright passed 12 with 2 skipped after
an outside-sandbox retry; sandboxed Chromium failed to register its Mach port.
The default Pages build passed. Logs use `/private/tmp/oci-split-*`.

The OCID correction lives in the shared runtime renderer called by generated
resources, rather than in the codegen template. OCI resources were regenerated
successfully; this distinction remains for review against the requested generator
change. No commit, push, or PR was made.

2026-12-12 review 8: external OCID reference lists now round-trip, including nested blocks; OE regeneration headers retain the selected SHA. Red/green and gate logs: `/private/tmp/ocd-review8-*.log` and `/private/tmp/ocd-review8-gates/`. React `tsc -b` reports missing `window.ocdAPI`; broad Vitest includes failing vendored LZ tests. Package suites pass; see gate logs for remaining results.
