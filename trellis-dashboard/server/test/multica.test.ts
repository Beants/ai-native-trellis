import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findMulticaWorkspaces } from '../src/scanner/worktree/multica.js';

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = mkdtempSync(join(tmpdir(), 'multica-root-'));
});

afterEach(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

function makeWorkspace(projectName: string, withTrellis = true): string {
  const dir = join(tmpRoot, 'ws-uuid-1', 'session-uuid-1', 'workdir', projectName);
  mkdirSync(dir, { recursive: true });
  if (withTrellis) mkdirSync(join(dir, '.trellis'));
  return dir;
}

describe('multica workspace discovery', () => {
  it('finds matching workdir', async () => {
    const path = makeWorkspace('SCPAssistant');
    const wts = await findMulticaWorkspaces(tmpRoot, 'SCPAssistant');
    expect(wts.length).toBe(1);
    expect(wts[0]?.path).toBe(path);
    expect(wts[0]?.type).toBe('multica');
    expect(wts[0]?.projectName).toBe('SCPAssistant');
  });

  it('does not match sibling projects with similar names (exact match)', async () => {
    makeWorkspace('SCP');
    makeWorkspace('SCPAssistant');
    const wts = await findMulticaWorkspaces(tmpRoot, 'SCP');
    expect(wts.length).toBe(1);
    expect(wts[0]?.projectName).toBe('SCP');
  });

  it('skips workdirs without .trellis', async () => {
    makeWorkspace('NoTrellis', false);
    const wts = await findMulticaWorkspaces(tmpRoot, 'NoTrellis');
    expect(wts).toEqual([]);
  });

  it('respects hiddenWorktrees filter', async () => {
    const path = makeWorkspace('Hidden');
    const wts = await findMulticaWorkspaces(tmpRoot, 'Hidden', [path]);
    expect(wts).toEqual([]);
  });

  it('returns empty for non-existent root', async () => {
    const wts = await findMulticaWorkspaces(join(tmpRoot, 'nope'), 'Anything');
    expect(wts).toEqual([]);
  });
});
