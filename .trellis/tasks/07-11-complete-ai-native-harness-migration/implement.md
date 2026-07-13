# Implementation Plan

1. Add failing marketplace invariants for the remaining workflow scripts, spec
   links, agent definitions, Superpowers lock/inventory, and optional skills.
2. Move `plan_contract_check.py` and `spec_freshness.py` into the workflow bundle,
   update the manifest, and add workflow invocation/documentation.
3. Move the four generic guidance documents into the spec template and update
   its indexes and README.
4. Add portable `review` and `verify` agent definitions plus explicit install docs.
5. Add a Superpowers sync/check script, lock, license, and materialized required
   skills under normal marketplace skill directories.
6. Package Multica plan team, Multica watchdog, and WeChat archive as optional
   skills; remove source-repository path and secret assumptions.
7. Repair all source-only links and commands across workflow/spec/release-plan.
8. Run three structured review passes and fix each verified finding.
9. Build the CLI and run five isolated experiments under
   `/Users/xu/Documents/fortest` using Git, HTTP, conflict, update, and workflow
   smoke scenarios.
10. Run the full quality gate and produce a requirement-by-requirement audit.
11. Add a dependency-free Marketplace Git-package bin that orchestrates
    `trellis init` plus one pinned multi-skill `skills add` call, document it as
    the primary install path, and validate it in an isolated project and HOME.

## Validation Commands

```bash
pnpm --filter @mindfoldhq/trellis lint
pnpm --filter @mindfoldhq/trellis typecheck
pnpm --filter @mindfoldhq/trellis build
pnpm --filter @mindfoldhq/trellis test
python3 -m compileall marketplace/workflows marketplace/skills
python3 marketplace/workflows/ai-native-harness-dev/scripts/workflow_integrity_check.py \
  --workflow marketplace/workflows/ai-native-harness-dev/workflow.md --json
node marketplace/scripts/sync-superpowers.mjs --check
git diff --check
```

## Review Gates

- Review 1: marketplace completeness and ownership boundaries.
- Review 2: runtime paths, safety, and external dependency behavior.
- Review 3: regression coverage and five-experiment evidence.

## Rollback Points

- Workflow runtime additions are isolated in one manifest and directory.
- Each optional skill has its own registry entry and can be removed independently.
- Superpowers files are regenerated from the lock rather than hand-maintained.
- No migration step mutates Trellis lifecycle or target-project state.
