import { describe, it, expect } from 'vitest';
import { readSpecIndexes } from '../src/scanner/spec-reader.js';
import { join } from 'node:path';

const SPEC_DIR = join(import.meta.dirname, 'fixtures', 'seed-project', '.trellis', 'spec');

describe('spec-reader', () => {
  it('reads multiple packages', () => {
    const indexes = readSpecIndexes(SPEC_DIR);
    const pkgs = indexes.map((i) => i.package).sort();
    expect(pkgs).toEqual(['frontend', 'guides']);
  });

  it('extracts title from H1', () => {
    const indexes = readSpecIndexes(SPEC_DIR);
    const guides = indexes.find((i) => i.package === 'guides');
    expect(guides?.title).toBe('Thinking Guides');
  });

  it('extracts entries from markdown table', () => {
    const indexes = readSpecIndexes(SPEC_DIR);
    const guides = indexes.find((i) => i.package === 'guides');
    expect(guides?.entries.length).toBeGreaterThan(0);
    const first = guides?.entries[0];
    expect(first?.title).toBeTruthy();
    expect(first?.path.endsWith('.md')).toBe(true);
  });

  it('returns empty for missing dir', () => {
    expect(readSpecIndexes(join(SPEC_DIR, 'does-not-exist'))).toEqual([]);
  });
});
