# Marketplace Migration Review

## Pass 1: Portability And Distribution Ownership

Scope:

- marketplace workflow, spec, release-plan, optional skills, and agents;
- workflow manifest inventory;
- source-only links and company/user environment values.

Findings and fixes:

- Removed the stale Multica manual materialization document; the dry-run-first
  initializer is the only materialization entry point.
- Replaced user paths, project names, workspace IDs, and service profile values
  with explicit placeholders.
- Repaired references to absent source-repository docs and old
  `ai-native-dev-process` paths.
- Expanded the portability contract from Markdown-only scanning to all shipped
  text assets.
- Replaced the real-bundle fixed asset-count assertion with manifest inventory
  comparison.

Result: no unresolved portability or distribution-ownership finding.

## Pass 2: Runtime Tests And Installation Contract

Scope:

- exact marketplace source and installed target paths;
- separation of workflow, spec, skills, agents, and optional integrations;
- tests that validate software development with the installed workflow.

Findings and fixes:

- Added a workflow bundle README with component matrix and independent install
  commands.
- Moved only runtime behavior tests into the workflow bundle: evidence baseline,
  gate-result append, PRD/plan gates, delivery, rollback, scar, and verification
  contracts.
- Kept distribution, bootstrap, workflow-integrity, and spec-freshness tests in
  maintainer ownership rather than shipping them as consumer runtime tests.
- Added independent WeChat skill tests and fixture under that optional skill.

Result: installed bundle carries 15 manifest assets; optional skills remain
absent unless separately installed.

## Pass 3: Lifecycle Data Flow And Hook Safety

Scope:

- Trellis workflow/config ownership;
- `after_start` and `after_finish` semantics;
- before/after/diff evidence data flow in a fresh installed project.

Findings and fixes:

- The source workflow implicitly depended on local config hooks and called
  `baseline diff` without guaranteeing before/after snapshots.
- Added explicit Phase 1.4 before snapshot and Phase 2.1b after snapshot/diff,
  using the same reviewed command set.
- Added `snapshot --if-missing` so repeated `after_start` events preserve the
  first before baseline and skip command execution.
- Kept `after_finish` out of final validation because it clears a session
  pointer and is not task completion.
- Documented a future Trellis-native config extension subsystem with explicit
  enablement, YAML-structured merge, ownership ledger, conflicts, update, and
  disable semantics. The current bundle does not patch `.trellis/config.yaml`.

Result: no unresolved blocking finding.

## Evidence

- CLI lint and typecheck passed.
- CLI build passed.
- Full CLI Vitest: 55 files, 1338 tests passed.
- Focused workflow/marketplace Vitest: 31 tests passed.
- Workflow runtime Python: 11 tests passed.
- Optional WeChat Python: 3 tests passed.
- Superpowers lock/hash check passed at
  `d884ae04edebef577e82ff7c4e143debd0bbec99`.
- Workflow integrity check passed with phases 1/2/3 and 9 required steps.
- Final Git-registry install under `/Users/xu/Documents/fortest` installed all
  15 assets; installed runtime tests passed; optional skills stayed absent;
  forbidden source/environment reference scan was empty.

## Five Reproducible Experiments

Root: `/Users/xu/Documents/fortest/ai-native-harness-experiments`

Re-run command:

```bash
node /Users/xu/Documents/fortest/ai-native-harness-experiments/run.mjs
```

All experiments ran against marketplace commit
`ef1c4db15c838e42f2b4b9073339e01435fb8e2a` and produced machine-readable
`result.json` files:

| Experiment | Scenario | Result |
| --- | --- | --- |
| `01-git-registry-install` | Git-backed fresh workflow and companion spec install | PASS |
| `02-http-registry-install` | HTTP-backed fresh workflow bundle install | PASS |
| `03-workflow-conflict` | User workflow preservation and `.new` preview | PASS |
| `04-registry-update` | Registry spec v1-to-v2 refresh with workflow conflict skipped | PASS |
| `05-runtime-smoke` | Before/after baseline, diff, gate event, and 11 installed runtime tests | PASS |

`summary.json` reports `status: PASS`, `passed: 5`, and `total: 5`. Independent
verification confirmed that every retained command exited zero and all 19
assertions across the five results are true. Git transport uses Git
`insteadOf` routing to a local bare repository; HTTP transport rewrites only
the experiment raw-content prefix to a local static server. All generated
registry, project, log, command, and result content remains below the root
listed above.
