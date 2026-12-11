# Handoff — OCI Designer Toolkit PRD roadmap + LZ Studio embed

Updated: 2026-12-11 (Claude Code, OracleDeveloper bot session)

## Where the work lives

- Worktree: `~/orca/workspaces/oci-designer-toolkit-fork/prd-base`, local branch `main`
  (no upstream). Base: `origin/master` `82147d845`. Head: `722b6f098` + uncommitted fix below.
- Main checkout `~/dev/oci-designer-toolkit-fork` (`feature/azure-gcp-stencils-aws-more`,
  1,622 unstaged deletions) — deliberately untouched. Do not clean it without owner OK.
- Per-task Orca worktrees (lz-upstream-studio, trust-*, hard-*, maint-*, cat-*, canvas-*)
  were consolidated into `main` and removed. Orca run `run_c5ac9553ee52` is finished
  (all workers exited; "failed" entries were retried dispatches that later succeeded).

## Done (locally verified)

All 13 roadmap issues plus LZ-STUDIO-001 are committed on local `main`:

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

Details per task: `docs/product/PORTFOLIO.md`, `SHARED_TASK_NOTES.remediation.md`.

## This session (2026-12-11)

- Re-ran the full gate on `main`: found 2 failing tests in
  `ocd/packages/react/src/architecture-agent/__tests__/OcdArchitectureAgent.test.ts`.
  Pre-existing on `origin/master` (from `b0cc873a7`), not caused by the roadmap.
  Cause: an earlier redaction pass rewrote the well-known public metadata address
  `169.254.169.254` to `192.0.2.40` (TEST-NET-1, which the guard correctly does not block)
  and mangled RFC1918 CIDR comments.
- Fix (UNCOMMITTED): restored `169.254.169.254` in the test and comments; fixed CIDR
  comments in `OcdArchitectureAgent.ts` (comment-only, no logic change).
- Gate results after fix — **locally verified**:
  - `cd ocd && npx tsc -b ./packages/react/tsconfig.lib.json --force` ✓
  - `cd ocd && npm test` ✓ react 88 files / 718 tests; query, core, import, export, model all pass
  - `cd ocd && npm run build:pages` ✓
  - `bash scripts/check-redaction.sh` ✓

## Next steps (need owner approval — not done)

1. Review + commit the uncommitted fix, e.g.
   `fix(test): restore cloud metadata IP mangled by redaction in agent SSRF tests`.
2. Cross-family review before PR (crew gate), secret scan before commit/PR.
3. Push `main` to a feature branch (include Linear `OCD-xxx` key if one exists — none found)
   and open PR(s) against `adibirzu/oci-designer-toolkit` `master`. One PR or per-wave
   split is the owner's call. No open PRs exist today.
4. After merge: comment/close GitHub issues #6–#18 (all still open, 0 comments).
5. Not yet done: browser smoke of the LZ Studio iframe page in a running Designer
   (`npm run web`) — only unit/build verified. Upstream Pages URL was HTTP 200 and
   iframe-embeddable as of 2026-12-07.
6. Optional: add `169.254.169.254` to the redaction allowlist so future passes don't
   rewrite it again.

No push, PR, merge, deploy, or issue mutation was performed.
