import { describe, it, expect } from 'vitest';
import { findOrcaWorktrees } from '../src/scanner/worktree/orca.js';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, 'fixtures', 'seed-project');

describe('orca worktree discovery', () => {
  it('returns empty for a repo with no extra worktrees', async () => {
    const wts = await findOrcaWorktrees(REPO);
    expect(wts).toEqual([]);
  });

  it('returns empty for non-git directory', async () => {
    const wts = await findOrcaWorktrees('/tmp');
    expect(wts).toEqual([]);
  });

  it('respects hiddenWorktrees filter (no-op when empty)', async () => {
    const wts = await findOrcaWorktrees(REPO, []);
    expect(wts).toEqual([]);
  });
});
