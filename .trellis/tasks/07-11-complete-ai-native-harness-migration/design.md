# Design: Complete Marketplace Content Migration

## Ownership Boundaries

- `marketplace/workflows/ai-native-harness-dev/` owns workflow text, deterministic
  runtime scripts, and workflow-local references.
- `marketplace/specs/ai-native-harness-dev/` owns reusable project guidance.
- `marketplace/skills/<name>/` owns separately installable behavior and optional
  integrations.
- `marketplace/agents/ai-native-harness-dev/` owns portable channel-agent source;
  installation remains explicit because Trellis has no marketplace-agent command.
- `marketplace/superpowers-lock.json` and a sync utility own the pinned upstream
  Superpowers materialization copied into normal marketplace skill directories.
- `marketplace/package.json` and a dependency-free Node bin own the one-command
  Marketplace install entry point. The bin orchestrates existing CLIs and
  installs its package-local workflow runtime bundle after validating the
  versioned manifest. This compatibility path is required because released
  Trellis versions can install the selected workflow text while ignoring bundle
  assets.
- Trellis Dashboard remains an external application; only its evidence contract
  stays in the spec template.

## Distribution Flow

1. Install/switch the workflow using existing Trellis workflow registry support.
2. Install the companion spec with existing Trellis spec registry support.
3. Install `release-plan` and required Superpowers skills with the existing
   marketplace skill installer.
4. Copy/install `review` and `verify` only on platforms that support those roles;
   the workflow retains its capability-based inline fallback.
5. Install Multica or WeChat skills only when their external capabilities are
   actually available.

The default onboarding entry point performs steps 1-3 in one Git-backed command:
it runs `trellis init` for the spec/workflow, then one pinned `skills` CLI call
for `release-plan` and the three required Superpowers skills not replaced by
Trellis-native planning or completion gates. It forwards Trellis platform flags,
fails immediately when either child command fails, and supports a dry-run that
performs no writes. Between the two child commands it validates
and atomically replaces `.trellis/workflows/ai-native-harness-dev/` from the
files shipped in the Marketplace Git package, so the distribution does not
depend on a future Trellis CLI release for workflow bundle support.

## Superpowers Snapshot

A release sync script reads an explicit local Superpowers checkout at an exact
commit, copies the allowlisted skill directories into `marketplace/skills/`,
records file SHA-256 values and the upstream MIT license, and supports `--check`
without network access. Registry consumers therefore receive actual files over
both HTTP and Git transports.

## Safety

- Workflow manifest paths stay relative to the bundle root.
- Optional integrations do not enter the base workflow manifest.
- External-write scripts remain dry-run by default.
- Source-specific hardcoded paths, workspace IDs, and credentials are removed.
- Copied content records provenance but is adapted to installed relative paths.
- The one-command installer executes only after the user explicitly invokes the
  Marketplace Git package. It does not execute from a workflow manifest.

## Compatibility and Rollback

Existing `spec`, `skill`, and `workflow` entries remain unchanged. Each added
component is independently removable. Reverting the marketplace files and index
entries removes the migration without changing Trellis runtime state or project
task lifecycle.
