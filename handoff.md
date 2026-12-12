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

## Known follow-ups (not blocking, out of scope)

- Discovery PLANs have no in-app apply path; drawer says review-only. Needs a designed
  handoff (touches apply authorization, a TRUST-006 non-goal).
- Command-center "Open Design" still uses guided intake (result is unsaved; Save prompts).
- Redaction-mangled IPs remain on `master` outside touched files (e.g. `OcdLzConfig.ts`
  `DEFAULT_HUB_VCN`, `LzngHubStep.tsx`, governance checks, parser test cases). Consider
  allow-listing well-known/RFC1918 addresses in the redaction tool and restoring them.
- Codegen canonical index must stay the Terraform consumer's own path (current scripts).
- Disk on this Mac is ~2.5 GiB free.
