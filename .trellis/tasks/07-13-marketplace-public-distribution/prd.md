# Prepare marketplace for public distribution

## Problem

The `marketplace/` content currently lives on an internal company GitLab
(`gitlab-cloud.hisense.com/ai-engineering-practices/trellis-marketplace.git`),
carries company branding ("公司内部", `hisense-trellis-marketplace`), hardcodes
internal hostnames in every install command, and ships no root LICENSE.
External consumers cannot clone it, cannot run the one-command installer, and
have no legal right to use the code even if they could reach it. Publishing to
the public internet requires neutralizing all company-specific content,
verifying the working tree is secret-free, adding licensing, and standing up a
new clean-history public repository.

## Success Metrics

- Anonymous `git clone` of the public repository succeeds with no credentials.
- The one-command installer runs end-to-end from a clean HOME on a machine that
  can reach only the public repo and public npm (assumes the Trellis CLI
  prerequisite in Constraints is met).
- Zero occurrences of internal hostnames, company brand strings, or local
  absolute paths in the published tree (`/Users/...`, `gitlab-cloud.hisense`).
- A recognized OSI license is present at the repository root.
- A single squashed initial commit represents the entire public history; no
  prior internal commit messages or authors are exposed.

## User Stories

- As an external developer, I want to clone the marketplace from a public host
  and follow the README to install the AI Native Harness workflow without any
  internal network access.
- As an OSS maintainer, I want a clear LICENSE and contribution guide so I know
  my rights and obligations before adopting or contributing.
- As a marketplace maintainer, I want a repeatable neutralization + publish
  pipeline so future releases can refresh the public repo without leaking new
  internal content.

## Acceptance Criteria

- [ ] A new public Git repository exists and is anonymously cloneable.
- [ ] The public repository's entire history is a single squashed initial
      commit (or a documented rebase) with no internal commit messages or
      author identities exposed.
- [ ] A working-tree secrets scan (gitleaks/trufflehog) runs clean against the
      content committed to the public repo.
- [ ] An OSI license file (MIT or Apache-2.0) exists at the public repo root.
- [ ] `superpowers-lock.json` provenance chain (commit, MIT license, SHA-256
      hashes) is intact and the sync source is publicly reachable.
- [ ] All install commands in README, `bin/`, `docs/`, and `tests/` reference
      the public repository URL; no `gitlab-cloud.hisense.com` URL remains.
- [ ] No company brand strings (`hisense`, `海信`, `公司内部`) or local
      absolute paths (`/Users/...`) remain in published Markdown or code.
- [ ] `package.json` name and description are brand-neutral; `private:true` is
      retained since distribution is Git-only (no npm publish).
- [ ] Optional company-specific skills (Multica, WeChat) either are absent from
      the public tree or are gated behind capability detection with no internal
      endpoints or identifiers exposed.
- [ ] Experiment docs no longer reference machine-local paths
      (`/Users/xu/Documents/fortest`); they are generalized or marked internal.
- [ ] README is rewritten for an external audience: public clone URL,
      prerequisites, and no "公司内部" framing.
- [ ] A CONTRIBUTING.md (and optionally CODE_OF_CONDUCT) is present.
- [ ] The public repo passes the existing validation commands from
      `implement.md` of the parent task (compileall, workflow integrity,
      superpowers --check, node --test).
- [ ] A repeatable publish/sync script or documented procedure exists so
      future updates re-neutralize and push without manual re-verification.

## Non-Goals

- Publishing the marketplace as an npm package (Git-only distribution chosen).
- Publishing the Trellis CLI (`@mindfoldhq/trellis`) itself — that is a
  separate decision and tracked as a prerequisite in Constraints, not done here.
- Publishing company-internal-only skills that have no external value.
- Changing workflow/spec/skill behavior or semantics — this task only
  neutralizes packaging and distribution surface, not functionality.
- Setting up public CI pipelines (can be a follow-up; validation runs locally
  before publish).
- Mirroring or preserving internal git history.

## Constraints

- **History strategy**: new clean-history repository with a single squashed
  initial commit. No prior internal history is exposed.
- **Distribution**: Git anonymous clone only; `package.json` stays `private:true`.
  Target repository: `https://github.com/Beants/trellis-marketplace` (created).
- **Neutralization**: performed in place in the working tree, then exported to
  the clean public repo.
- **External prerequisite (verified public)**: the one-command installer
  invokes `@mindfoldhq/trellis` on npm, confirmed publicly installable
  (v0.6.6 on registry.npmjs.org). End-to-end public install therefore works
  without a CLI release; this task only documents the version prerequisite.
- Preserve unrelated dirty-worktree changes in the source repository.
- Do not commit or push without explicit confirmation.
- Keep the internal company repository functional; neutralization must not
  break the internal install path (a neutral tree should install identically
  once URLs are environment-configurable or the internal fork retains its URLs).
- Runtime Python and Node compatibility floors are unchanged.
