import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const execFileAsync = promisify(execFile);

export interface WorktreeStatus {
  dirty: boolean;
  ahead: number;
  behind: number;
  lastCommitMessage: string | null;
  lastCommitDate: string | null;
}

export async function getWorktreeStatus(worktreePath: string): Promise<WorktreeStatus | null> {
  if (!existsSync(join(worktreePath, '.git'))) return null;

  try {
    const [statusResult, logResult, aheadBehindResult] = await Promise.all([
      execFileAsync('git', ['status', '--porcelain'], { cwd: worktreePath, maxBuffer: 1024 * 1024 }),
      execFileAsync('git', ['log', '-1', '--format=%s\t%cI'], { cwd: worktreePath, maxBuffer: 1024 * 1024 }).catch(() => ({ stdout: '' })),
      execFileAsync('git', ['rev-list', '--left-right', '--count', '@{upstream}...HEAD'], { cwd: worktreePath, maxBuffer: 1024 * 1024 }).catch(() => ({ stdout: '0\t0' })),
    ]);

    const dirty = statusResult.stdout.trim().length > 0;
    const [msg, date] = logResult.stdout.trim().split('\t');
    const [behind, ahead] = aheadBehindResult.stdout.trim().split('\t').map((n) => parseInt(n, 10) || 0);

    return {
      dirty,
      ahead: ahead || 0,
      behind: behind || 0,
      lastCommitMessage: msg || null,
      lastCommitDate: date || null,
    };
  } catch {
    return null;
  }
}
