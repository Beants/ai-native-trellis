# Implementation Plan

1. Add a neutralization invariant script
   (`marketplace/scripts/check-public-ready.mjs`, dependency-free Node) that
   fails when any contract condition from `design.md` is violated: internal
   hostnames, brand strings, local absolute paths, missing LICENSE,
   non-neutral package name. Start with it failing.
2. **Prerequisite check (DONE)**: `@mindfoldhq/trellis` is confirmed publicly
   installable from npm (v0.6.6 on registry.npmjs.org). Document the version
   prerequisite in the README; no CLI publish needed.
3. Parameterize `bin/trellis-ai-native-init.mjs` with a `--source <url>` flag
   (default = `https://github.com/Beants/trellis-marketplace.git`). Update its
   tests to cover the override.
4. Replace every `gitlab-cloud.hisense.com/...` reference in README, `docs/`,
   `bin/`, and `tests/` with `https://github.com/Beants/trellis-marketplace`
   (or the `--source` flag for internal override).
5. Neutralize brand strings: rename `package.json` (`hisense-trellis-marketplace`
   → neutral), rewrite descriptions, remove "公司内部" / "hisense" / "海信"
   wording across all Markdown.
6. Generalize or internal-flag machine-local paths in `docs/experiments/`
   (`/Users/xu/Documents/fortest` etc.).
7. Audit optional company skills (Multica, WeChat if present): ensure no
   internal endpoints, workspace IDs, or identifiers leak. Gate behind
   capability detection or exclude from the public tree.
8. Add `LICENSE` (MIT or Apache-2.0) at the marketplace root.
9. Add `CONTRIBUTING.md` (and optionally `CODE_OF_CONDUCT.md`).
10. Rewrite `README.md` for an external audience: public clone URL,
    prerequisites (including the Trellis CLI public-availability note), no
    internal framing.
11. Verify `superpowers-lock.json` upstream sync source is publicly reachable;
    update the lock note if the source moved.
12. Build the publish script (`marketplace/scripts/publish-public.mjs`):
    export neutral tree to staging (excluding `.git/.omo/__pycache__`) → run
    `check-public-ready.mjs` → run secrets scan → init fresh git → single
    commit with neutral identity → run full validation in staging. Push is a
    separate manual step, not in the script.
13. Run `check-public-ready.mjs` + secrets scan (gitleaks or trufflehog) +
    full validation in the source tree; fix any finding.
14. The public repository `Beants/trellis-marketplace` is already created on
    GitHub. Run the publish script to staging, validate, then **human gate**
    before push.
15. After push: anonymous clone test from a clean directory; run the
    one-command installer against the public URL in an isolated HOME.

## Validation Commands

```bash
# Neutralization invariants (must pass with zero findings)
node marketplace/scripts/check-public-ready.mjs

# Secrets scan on the staged tree
gitleaks detect --source <staging-dir> --no-banner || \
  trufflehog filesystem --dir <staging-dir> --only-verified

# Existing quality gate (from parent task)
pnpm --filter @mindfoldhq/trellis lint
pnpm --filter @mindfoldhq/trellis typecheck
pnpm --filter @mindfoldhq/trellis build
pnpm --filter @mindfoldhq/trellis test
python3 -m compileall marketplace/workflows marketplace/skills
python3 marketplace/workflows/ai-native-harness-dev/scripts/workflow_integrity_check.py \
  --workflow marketplace/workflows/ai-native-harness-dev/workflow.md --json
node marketplace/scripts/sync-superpowers.mjs --check
node --test marketplace/tests/*.test.mjs
git diff --check
```

## Review Gates

- Review 1: neutralization completeness — re-run the invariant script and a
  manual read of README/package.json; confirm zero internal surface.
- Review 2: secrets + history safety — confirm the staging tree scan is clean
  and the squashed commit exposes nothing internal.
- Review 3: end-to-end public install — anonymous clone + installer run from a
  clean HOME succeeds (or fails clearly on the documented CLI prerequisite).

## Rollback Points

- All neutralization edits are reversible via git before the public push.
- The public repository can be deleted or made private after push if a leak is
  discovered; the squashed history contains nothing not already in the working
  tree, so blast radius equals the working-tree content.
- The `--source` flag means the internal install path never depends on the
  public URL, so internal consumers are unaffected by any public rollback.
- No step mutates Trellis runtime state, workflow semantics, or the parent
  task's deliverables.
