import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';
import type { Config, ProjectData, ProjectRef, RichTask, Worktree } from '../schemas/types.js';
import { parseTask } from './task-parser.js';
import { readSpecIndexes } from './spec-reader.js';
import { computeProjectActivity } from './activity.js';
import { findOrcaWorktrees } from './worktree/orca.js';
import { findMulticaWorkspaces } from './worktree/multica.js';
import { getWorktreeStatus } from '../lib/worktree-status.js';
import { isSubpath } from './paths.js';
import { logger } from '../lib/logger.js';

/**
 * Scan a single project at `ref.path`. Reads:
 *   - .trellis/config.yaml (for packages / defaultPackage — simple parse)
 *   - .trellis/spec/<pkg>/index.md (spec indexes)
 *   - .trellis/tasks/<task-id>/task.json + markdown presence flags
 *   - .trellis/tasks/archive/<task-id>/... (archived tasks marked as such)
 *   - .trellis/workspace/<developer>/ (developer list)
 *
 * Then runs orca + multica worktree discovery.
 */
export async function scanProject(
  ref: ProjectRef,
  config: Config,
): Promise<ProjectData> {
  const basePath = ref.path;
  const trellisDir = join(basePath, '.trellis');

  if (!existsSync(trellisDir)) {
    return projectWithError(ref, `.trellis/ not found at ${basePath}`);
  }

  try {
    const configSummary = readTrellisConfigSummary(join(trellisDir, 'config.yaml'));
    const specIndexes = readSpecIndexes(join(trellisDir, 'spec'));
    const tasks = scanTasks(join(trellisDir, 'tasks'), ref.id);
    const developers = scanDevelopers(join(trellisDir, 'workspace'));
    const lastActivityAt = computeProjectActivity(join(trellisDir, 'tasks'));
    const worktrees = await discoverWorktrees(ref, config);

    return {
      id: ref.id,
      name: ref.name,
      path: basePath,
      configSummary,
      specIndexes,
      tasks,
      worktrees,
      developers,
      lastActivityAt,
    };
  } catch (err) {
    logger.warn({ err, projectId: ref.id }, 'scan failed');
    return projectWithError(ref, `scan failed: ${(err as Error).message}`);
  }
}

function projectWithError(ref: ProjectRef, message: string): ProjectData {
  return {
    id: ref.id,
    name: ref.name,
    path: ref.path,
    configSummary: { packages: [], defaultPackage: null },
    specIndexes: [],
    tasks: [],
    worktrees: [{ type: 'main', path: ref.path, branch: null, projectName: ref.name }],
    developers: [],
    lastActivityAt: new Date(0),
    scanError: message,
  };
}

/**
 * Very lightweight .trellis/config.yaml parser — we only care about
 * `packages:` keys and `default_package`. Not a real YAML parser.
 */
function readTrellisConfigSummary(configPath: string): {
  packages: string[];
  defaultPackage: string | null;
} {
  if (!existsSync(configPath)) return { packages: [], defaultPackage: null };
  try {
    const raw = readFileSync(configPath, 'utf-8');
    const packages: string[] = [];
    let defaultPackage: string | null = null;
    let inPackages = false;

    for (const line of raw.split('\n')) {
      if (line.startsWith('packages:')) {
        inPackages = true;
        continue;
      }
      if (inPackages) {
        const m = line.match(/^\s{2}(\w[\w-]*):\s*$/);
        if (m && m[1]) {
          packages.push(m[1]);
          continue;
        }
        if (!line.startsWith(' ') && line.trim() !== '') inPackages = false;
      }
      if (!inPackages) {
        const m = line.match(/^default_package:\s*(\S+)/);
        if (m && m[1]) defaultPackage = m[1];
      }
    }

    return { packages, defaultPackage };
  } catch {
    return { packages: [], defaultPackage: null };
  }
}

function scanTasks(tasksDir: string, projectId: string): RichTask[] {
  if (!existsSync(tasksDir)) return [];
  const tasks: RichTask[] = [];

  const archiveDir = join(tasksDir, 'archive');
  const activeDirs = findTaskDirs(tasksDir).filter((d) => !isSubpath(archiveDir, d));
  const archivedDirs = findTaskDirs(archiveDir);

  for (const taskDir of activeDirs) {
    const t = parseTask(taskDir, projectId, false);
    if (t) tasks.push(t);
  }
  for (const taskDir of archivedDirs) {
    const t = parseTask(taskDir, projectId, true);
    if (t) tasks.push(t);
  }

  return tasks;
}

function findTaskDirs(rootDir: string): string[] {
  if (!existsSync(rootDir)) return [];
  const matches = globSync(join(rootDir, '**', 'task.json'));
  return matches.map((p) => p.slice(0, Math.max(0, p.lastIndexOf('/'))));
}

function scanDevelopers(workspaceDir: string): string[] {
  if (!existsSync(workspaceDir)) return [];
  try {
    return readdirSync(workspaceDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
}

async function discoverWorktrees(ref: ProjectRef, config: Config): Promise<Worktree[]> {
  const hidden = config.hiddenWorktrees;
  const main: Worktree = {
    type: 'main',
    path: ref.path,
    branch: null,
    projectName: ref.name,
  };

  const [orca, multica] = await Promise.all([
    findOrcaWorktrees(ref.path, hidden),
    findMulticaWorkspaces(config.multica.workspacesRoot, ref.name, hidden),
  ]);

  const all = [main, ...orca, ...multica];
  const withStatus = await Promise.all(
    all.map(async (w) => {
      const status = await getWorktreeStatus(w.path);
      return { ...w, ...status };
    }),
  );

  return withStatus;
}
