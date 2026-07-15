import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, saveConfig, defaultConfig } from '../src/scanner/config-store.js';
import type { Config } from '../src/schemas/types.js';

let tmpDir: string;
let configPath: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), 'tdash-test-'));
  configPath = join(tmpDir, 'config.json');
});

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('config-store', () => {
  it('defaultConfig returns valid Config', () => {
    const cfg = defaultConfig();
    expect(cfg.version).toBe(1);
    expect(cfg.projects).toEqual([]);
    expect(cfg.refresh.autoRefresh).toBe(true);
    expect(cfg.refresh.intervalSeconds).toBe(30);
  });

  it('loadConfig returns default when file missing, and writes default to disk', () => {
    expect(existsSync(configPath)).toBe(false);
    const cfg = loadConfig(configPath);
    expect(cfg.version).toBe(1);
    expect(existsSync(configPath)).toBe(true);
  });

  it('saveConfig + loadConfig round-trip', () => {
    const cfg: Config = {
      version: 1,
      projects: [{ id: 'p1', name: 'Proj', path: '/tmp/proj', hidden: false, starred: false, sortOrder: 0 }],
      multica: { workspacesRoot: '/tmp/multica' },
      refresh: { autoRefresh: false, intervalSeconds: 60 },
      hiddenWorktrees: ['/tmp/hidden-wt'],
      marketplace: { source: 'gh:mindfold-ai/marketplace' },
    };
    saveConfig(cfg, configPath);
    const loaded = loadConfig(configPath);
    expect(loaded).toEqual(cfg);
  });

  it('loadConfig falls back to default on corrupt JSON', () => {
    writeFileSync(configPath, '{ not valid json', 'utf-8');
    const cfg = loadConfig(configPath);
    expect(cfg.projects).toEqual([]);
    expect(readFileSync(configPath, 'utf-8')).toBe('{ not valid json');
  });

  it('saveConfig rejects invalid config via schema', () => {
    const bad = { version: 999, projects: [] } as unknown as Config;
    expect(() => saveConfig(bad, configPath)).toThrow();
  });
});
