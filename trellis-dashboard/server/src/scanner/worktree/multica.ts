import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { glob } from 'glob';
import type { Worktree } from '../../schemas/types.js';

export async function findMulticaWorkspaces(
  multicaRoot: string,
  projectName: string,
  hiddenWorktrees: string[] = [],
): Promise<Worktree[]> {
  if (!existsSync(multicaRoot)) return [];

  const safeName = projectName.replace(/[*?[\]{}()]/g, (m) => `[${m}]`);
  const pattern = join(multicaRoot, '*', '*', 'workdir', safeName);

  let matches: string[];
  try {
    matches = await glob(pattern, { nodir: false });
  } catch {
    return [];
  }

  return matches
    .filter((p) => existsSync(join(p, '.trellis')))
    .filter((p) => !hiddenWorktrees.includes(p))
    .map((path) => ({
      type: 'multica' as const,
      path,
      branch: null,
      projectName,
    }));
}
