import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { searchSpec, searchJournal } from '../src/scanner/knowledge-search.js';

let project: string;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'ks-'));
});
afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

function writeRel(rel: string, content: string): void {
  const full = join(project, ...rel.split('/'));
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

describe('knowledge-search', () => {
  it('searchSpec matches body, extracts title + path + snippet', () => {
    writeRel('.trellis/spec/guides/index.md', '# Thinking Guides\n\nEvidence activation is required.\n');
    const r = searchSpec(project, 'p1', 'evidence');
    expect(r).toHaveLength(1);
    expect(r[0]?.source).toBe('spec');
    expect(r[0]?.title).toBe('Thinking Guides');
    expect(r[0]?.path).toBe('.trellis/spec/guides/index.md');
    expect(r[0]?.snippet.toLowerCase()).toContain('evidence');
  });

  it('searchJournal matches journal files', () => {
    writeRel('.trellis/workspace/xu/journal-1.md', '# Session\n\nFixed evidence activation bug.\n');
    const r = searchJournal(project, 'p1', 'evidence');
    expect(r).toHaveLength(1);
    expect(r[0]?.source).toBe('journal');
    expect(r[0]?.path).toContain('journal-1.md');
  });

  it('returns empty when nothing matches', () => {
    writeRel('.trellis/spec/guides/index.md', '# Nothing here\n');
    expect(searchSpec(project, 'p1', 'evidence')).toEqual([]);
  });

  it('does not match files outside the glob', () => {
    writeRel('.trellis/tasks/foo/prd.md', '# evidence task\n');
    expect(searchSpec(project, 'p1', 'evidence')).toEqual([]);
    expect(searchJournal(project, 'p1', 'evidence')).toEqual([]);
  });

  it('falls back to path as title when no H1', () => {
    writeRel('.trellis/spec/guides/no-h1.md', 'Evidence without a heading.\n');
    const r = searchSpec(project, 'p1', 'evidence');
    expect(r[0]?.title).toBe('.trellis/spec/guides/no-h1.md');
  });
});
