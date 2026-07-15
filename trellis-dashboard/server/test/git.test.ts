import { describe, it, expect } from 'vitest';
import { execGitWorktreeList, parsePorcelain } from '../src/lib/git.js';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, 'fixtures', 'seed-project');

describe('git', () => {
  describe('parsePorcelain', () => {
    it('parses a simple main-only output', () => {
      const out = `worktree ${REPO}\nHEAD abc123\nbranch refs/heads/main\n`;
      const entries = parsePorcelain(out);
      expect(entries.length).toBe(1);
      expect(entries[0]?.path).toBe(REPO);
      expect(entries[0]?.branch).toBe('main');
      expect(entries[0]?.bare).toBe(false);
    });

    it('parses main + worktree', () => {
      const out = [
        `worktree ${REPO}`,
        'HEAD abc123',
        'branch refs/heads/main',
        '',
        'worktree /tmp/wt1',
        'HEAD def456',
        'branch refs/heads/feature/x',
        '',
      ].join('\n');
      const entries = parsePorcelain(out);
      expect(entries.length).toBe(2);
      expect(entries[1]?.path).toBe('/tmp/wt1');
      expect(entries[1]?.branch).toBe('feature/x');
    });

    it('parses detached worktree', () => {
      const out = [
        `worktree ${REPO}`,
        'HEAD abc',
        'branch refs/heads/main',
        '',
        'worktree /tmp/wt2',
        'HEAD xyz',
        'detached',
        '',
      ].join('\n');
      const entries = parsePorcelain(out);
      expect(entries[1]?.detached).toBe(true);
      expect(entries[1]?.branch).toBeNull();
    });

    it('parses bare repo', () => {
      const out = 'worktree /tmp/bare.git\nbare\n';
      const entries = parsePorcelain(out);
      expect(entries[0]?.bare).toBe(true);
    });
  });

  describe('execGitWorktreeList', () => {
    it('runs against the seed fixture repo', async () => {
      const entries = await execGitWorktreeList(REPO);
      expect(entries.length).toBeGreaterThanOrEqual(1);
      expect(entries[0]?.path).toBe(REPO);
    });

    it('throws for non-git directory', async () => {
      await expect(execGitWorktreeList('/tmp')).rejects.toThrow();
    });
  });
});
