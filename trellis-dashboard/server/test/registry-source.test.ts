import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readRegistrySource } from '../src/scanner/registry-source.js';

let project: string;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'reg-'));
  mkdirSync(join(project, '.trellis'), { recursive: true });
});
afterEach(() => rmSync(project, { recursive: true, force: true }));

function writeConfig(content: string): void {
  writeFileSync(join(project, '.trellis', 'config.yaml'), content);
}

describe('readRegistrySource', () => {
  it('reads registry.spec.source', () => {
    writeConfig([
      'packages:',
      '  cli:',
      'registry:',
      '  spec:',
      '    source: https://gitlab-cloud.hisense.com/a/b/trellis-marketplace.git',
      '    template: foo',
      'default_package: cli',
    ].join('\n'));
    expect(readRegistrySource(project)).toBe(
      'https://gitlab-cloud.hisense.com/a/b/trellis-marketplace.git',
    );
  });

  it('strips surrounding quotes', () => {
    writeConfig('registry:\n  spec:\n    source: "https://github.com/o/r"');
    expect(readRegistrySource(project)).toBe('https://github.com/o/r');
  });

  it('returns null when registry has no spec', () => {
    writeConfig('registry:\n  workflow:\n    source: https://x/y');
    expect(readRegistrySource(project)).toBeNull();
  });

  it('returns null when spec has no source', () => {
    writeConfig('registry:\n  spec:\n    template: foo');
    expect(readRegistrySource(project)).toBeNull();
  });

  it('returns null when there is no registry section', () => {
    writeConfig('packages:\n  cli:\ndefault_package: cli');
    expect(readRegistrySource(project)).toBeNull();
  });

  it('returns null when config.yaml is missing', () => {
    expect(readRegistrySource(project)).toBeNull();
  });
});
