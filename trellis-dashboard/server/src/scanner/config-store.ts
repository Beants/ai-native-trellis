import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { ConfigSchema, type Config } from '../schemas/types.js';
import { logger } from '../lib/logger.js';

export const DEFAULT_CONFIG_DIR = join(homedir(), '.trellis-dashboard');
export const DEFAULT_CONFIG_PATH = join(DEFAULT_CONFIG_DIR, 'config.json');

export const DEFAULT_MULTICA_ROOT = join(
  homedir(),
  'multica_workspaces_desktop-api.multica.ai',
);

export function defaultConfigPath(): string {
  if (process.env.TRELLIS_DASHBOARD_CONFIG) {
    return process.env.TRELLIS_DASHBOARD_CONFIG;
  }
  return DEFAULT_CONFIG_PATH;
}

export function defaultConfig(): Config {
  return ConfigSchema.parse({
    version: 1,
    projects: [],
    multica: { workspacesRoot: DEFAULT_MULTICA_ROOT },
    refresh: { autoRefresh: true, intervalSeconds: 30 },
    hiddenWorktrees: [],
    marketplace: { source: 'gh:mindfold-ai/marketplace' },
  });
}

export function loadConfig(path: string = defaultConfigPath()): Config {
  if (!existsSync(path)) {
    logger.info({ path }, 'config not found, creating default');
    const cfg = defaultConfig();
    saveConfig(cfg, path);
    return cfg;
  }
  try {
    const raw = readFileSync(path, 'utf-8');
    const parsed = JSON.parse(raw);
    return ConfigSchema.parse(parsed);
  } catch (err) {
    logger.warn({ path, err }, 'config corrupt or invalid, falling back to default');
    return defaultConfig();
  }
}

export function saveConfig(cfg: Config, path: string = defaultConfigPath()): void {
  const validated = ConfigSchema.parse(cfg);
  const lastSlash = path.lastIndexOf('/');
  const dir = lastSlash > 0 ? path.slice(0, lastSlash) : '.';
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(validated, null, 2), 'utf-8');
  renameSync(tmp, path);
}

export function ensureConfigDir(): void {
  if (!existsSync(DEFAULT_CONFIG_DIR)) {
    mkdirSync(DEFAULT_CONFIG_DIR, { recursive: true });
  }
}
