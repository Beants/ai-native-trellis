import type { Worktree } from '../../schemas/types.js';
import { execGitWorktreeList } from '../../lib/git.js';

/**
 * Find Orca worktrees by running `git worktree list` in the main repo.
 * The first entry is the main repo itself — we skip it (the caller adds
 * the main entry separately).
 *
 * Returns worktrees that are NOT bare and NOT detached (real branches).
 */
export async function findOrcaWorktrees(
  mainPath: string,
  hiddenWorktrees: string[] = [],
): Promise<Worktree[]> {
  let entries;
  try {
    entries = await execGitWorktreeList(mainPath);
  } catch {
    // No .git or git error → no orca worktrees
    return [];
  }

  const projectName = mainPath.slice(Math.max(0, mainPath.lastIndexOf('/') + 1));

  return entries
    .slice(1) // skip main repo itself
    .filter((e) => !e.bare)
    .filter((e) => !hiddenWorktrees.includes(e.path))
    .map((e) => ({
      type: 'orca' as const,
      path: e.path,
      branch: e.branch ?? (e.detached ? '(detached)' : null),
      projectName,
    }));
}
