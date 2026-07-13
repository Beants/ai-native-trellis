# Design: Marketplace Public Distribution

## Strategy Summary

Neutralize the marketplace working tree so it is brand- and host-agnostic, then
export it to a new clean-history public repository as a single squashed
commit. The neutralized tree becomes the canonical source; a parameterizable
source URL lets the same tree serve both public (default) and internal
(override) consumers without maintaining two forks.

## Ownership Boundaries

- **Public repository root** owns LICENSE, README, CONTRIBUTING, and the
  neutralized `marketplace/` content tree.
- **`bin/trellis-ai-native-init.mjs`** owns the installer entry point. It
  gains a `--source <url>` flag (default = public repo URL) so internal
  consumers can point at the internal mirror without code edits.
- **README + docs/** own user-facing install instructions. They reference only
  the public URL; any internal-only notes move out of the public tree.
- **A publish script** (new, under `marketplace/scripts/`) owns the
  export → scan → squash → push pipeline so releases are repeatable.
- **`@mindfoldhq/trellis` CLI** is an external prerequisite, confirmed
  publicly installable (v0.6.6 on registry.npmjs.org). This task documents the
  version prerequisite; it does not own CLI releases.

## Neutralization Contract

The tree is "neutral" when ALL of these hold (machine-checkable):

1. No `gitlab-cloud.hisense.com` hostname anywhere in tracked content.
2. No brand strings `hisense` / `海信` / `公司内部` / `hisense-trellis`.
3. No local absolute paths (`/Users/`, `/home/`) outside of third-party
   provenance records.
4. A root LICENSE exists.
5. `package.json` name/description are brand-neutral.
6. Optional company skills expose no internal endpoints or identifiers.

### Host/URL Handling

Install commands reference a single source URL. Two layers:

- **Installer (`bin/`)**: source URL is a constant with a `--source` override.
  Default constant = `https://github.com/Beants/trellis-marketplace.git`.
- **Docs (README, ai-installation-protocol, experiments)**: hardcode the public
  URL only. The internal mirror, if kept, is documented as "pass `--source`".

This means the same committed tree works for public clone and internal use;
no fork divergence for URL reasons.

## Distribution Flow

1. External user clones the public repo (or runs `npm exec --package=git+<public-url>`).
2. The installer defaults to the public source, runs `trellis init` (requires
   public `@mindfoldhq/trellis`), then the pinned `skills add`, then copies the
   versioned workflow bundle.
3. Optional skills install only when their capabilities are available.

## Publish Pipeline

A repeatable procedure (script + manual gate):

1. **Verify clean working tree** — no uncommitted changes to the neutral content.
2. **Run neutralization invariant checks** (the contract above) — fail fast.
3. **Run secrets scan** on the tree — gitleaks/trufflehog, zero findings.
4. **Export** — copy the neutral tree to a staging directory (excluding
   `.git`, `.omo/`, `__pycache__`).
5. **Init fresh git** in staging, single `git commit` with a neutral author
   identity and a generic message (e.g. "Initial public release").
6. **Run full validation** (compileall, workflow integrity, superpowers
   --check, node --test) inside staging — must pass.
7. **Manual gate** — human confirms before push.
8. **Push** to the public remote, set as `origin`.

Steps 1-6 are scriptable; step 7 is an explicit human confirmation per project
Constraints ("do not push without explicit confirmation").

## Safety

- Single squashed commit means no internal commit messages, author emails, or
  historical secrets are exposed. Working-tree scan is sufficient because
  history carries nothing extra.
- `superpowers-lock.json` already records upstream commit + hashes; the sync
  source must be publicly reachable (verify, do not assume).
- Optional external-write skills remain dry-run by default — unchanged.
- The publish script never pushes without the manual gate.

## Compatibility and Rollback

- Neutralizing URLs in place is reversible via git until the public repo is
  pushed; after push, the public repo can be deleted/made private.
- The internal company repository continues to function: internal consumers
  pass `--source <internal-url>` to the same neutral installer, so no internal
  install path breaks.
- If `@mindfoldhq/trellis` regresses to private, the marketplace repo can still
  be published; external install only fails at the `trellis init` step with a
  clear prerequisite message. As of this writing the CLI is public (v0.6.6).
- No change to workflow/spec/skill semantics, so reverting is purely a
  packaging concern.
