# Complete AI-native harness marketplace migration and experiments

## Problem

The AI Native Harness workflow has been partially moved into the Trellis
marketplace, but portable runtime scripts, generic specs, read-only agents,
optional integrations, and its Superpowers methodology dependencies are still
split across `/Users/xu/Documents/Projects/AINativeDevProcess`.

## Success

Publishing the `marketplace/` repository to an internal Git server provides all
portable AI Native Harness content. Consumers can install the workflow bundle,
spec template, skills, and agents through their existing marketplace mechanisms
without needing the source AINativeDevProcess repository.

## Users

- Company developers consuming the internal Trellis marketplace.
- Marketplace maintainers updating the AI Native Harness release.
- Trellis maintainers validating that workflow bundles remain sandboxed.

## Requirements

1. Keep the existing workflow bundle design and its
   `.trellis/workflows/<workflow-id>/` sandbox.
2. Move the remaining portable governance scripts into the workflow bundle.
3. Move generic AI Native guidance into the companion spec template.
4. Move `review` and `verify` definitions into marketplace agent content without
   changing Trellis core agent installation semantics.
5. Package Multica team setup, Multica watchdog, and WeChat archival as separate
   optional marketplace skills.
6. Materialize the required Superpowers skills as actual marketplace files,
   including upstream commit, MIT license, file hashes, and a release sync/check
   script. Do not use a Git submodule.
7. Repair workflow/skill/spec references that only work in the source repository.
8. Document exact source and target paths plus separate install commands.
9. Preserve all existing marketplace and Trellis behavior outside the workflow
   bundle support already under development.
10. Perform at least three review passes and fix verified findings.
11. Perform five experiments only below `/Users/xu/Documents/fortest`, retaining
    commands and assertions for each experiment.
12. Provide a Marketplace-only one-command installer that installs the companion
    spec, workflow runtime bundle, `release-plan`, and the three required
    Superpowers skills not replaced by Trellis-native planning or completion
    gates, without requiring a Trellis CLI release.

## Acceptance Criteria

- [ ] Every script invoked by the installed workflow exists below
      `.trellis/workflows/ai-native-harness-dev/scripts/`.
- [ ] `plan_contract_check.py` and `spec_freshness.py` are distributed and
      documented as advisory checks.
- [ ] The spec template includes script-first, methodology ownership, tool
      interaction, and Trellis extension-point guidance.
- [ ] Marketplace contains portable `review` and `verify` agent definitions with
      installation instructions.
- [ ] Superpowers skills are real tracked files, not gitlinks, and `--check`
      verifies upstream commit, license, inventory, and hashes.
- [ ] Multica plan team, Multica watchdog, and WeChat archive install independently
      and are not part of the base workflow manifest.
- [ ] No shipped Markdown link or command depends on an absent
      AINativeDevProcess `docs/` or `scripts/` path.
- [ ] Existing workflow resolver/bundle tests, CLI lint/typecheck/build, full
      Vitest, Python compilation/tests, workflow integrity, and skill validation pass.
- [ ] Three recorded review passes have no unresolved blocking findings.
- [x] Five experiment directories under `/Users/xu/Documents/fortest` finish with
      machine-readable PASS results.
- [ ] A user can execute one Git-backed Marketplace command from a project root
      and receive the spec, workflow, all 15 runtime assets, `release-plan`, and
      the three required Superpowers skills.

## Non-Goals

- Adding `type: harness`, `trellis harness`, or another Trellis product model.
- Making workflow switching install specs, skills, or agents automatically.
- Shipping Trellis Dashboard inside the marketplace workflow.
- Installing company credentials or enabling external writes by default.
- Reimplementing Trellis registry or skill-copy semantics inside the Marketplace
  installer. It must orchestrate the existing `trellis` and `skills` CLIs, but
  may install the versioned workflow runtime files shipped inside its own Git
  package so released Trellis versions do not drop those assets.
- Publishing a custom Trellis CLI or requiring an upstream Trellis release.

## Constraints

- Preserve unrelated dirty-worktree changes.
- Do not commit or push without explicit confirmation.
- Runtime Python remains compatible with the project Python floor.
- Optional tools must default to dry-run or read-only where external writes exist.
- All generated experiment content stays below `/Users/xu/Documents/fortest`.
