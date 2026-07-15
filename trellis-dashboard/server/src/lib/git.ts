import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface RawWorktreeEntry {
  path: string;
  commit: string;
  branch: string | null;
  bare: boolean;
  detached: boolean;
}

/**
 * Run `git worktree list --porcelain` in `cwd` and parse the output.
 * Porcelain format is stable across git versions:
 *
 *   worktree /path/to/main
 *   HEAD <sha>
 *   branch refs/heads/main
 *
 *   worktree /path/to/wt1
 *   HEAD <sha>
 *   detached
 *
 *   (blank line separates entries)
 */
export async function execGitWorktreeList(cwd: string): Promise<RawWorktreeEntry[]> {
  let stdout: string;
  try {
    const res = await execFileAsync('git', ['worktree', 'list', '--porcelain'], {
      cwd,
      maxBuffer: 1024 * 1024,
    });
    stdout = res.stdout;
  } catch (err) {
    throw new Error(`git worktree list failed in ${cwd}: ${(err as Error).message}`);
  }

  return parsePorcelain(stdout);
}

export function parsePorcelain(stdout: string): RawWorktreeEntry[] {
  const entries: RawWorktreeEntry[] = [];
  const blocks = stdout.split('\n\n').map((b) => b.trim()).filter(Boolean);

  for (const block of blocks) {
    const lines = block.split('\n');
    let path = '';
    let head = '';
    let branch: string | null = null;
    let bare = false;
    let detached = false;

    for (const line of lines) {
      if (line.startsWith('worktree ')) {
        path = line.slice('worktree '.length).trim();
      } else if (line.startsWith('HEAD ')) {
        head = line.slice('HEAD '.length).trim();
      } else if (line.startsWith('branch ')) {
        const ref = line.slice('branch '.length).trim();
        branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : ref;
      } else if (line === 'bare') {
        bare = true;
      } else if (line === 'detached') {
        detached = true;
      }
    }

    if (path) {
      entries.push({ path, commit: head, branch, bare, detached });
    }
  }

  return entries;
}
