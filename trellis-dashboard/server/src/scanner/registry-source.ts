/**
 * Read a project's marketplace registry source from `.trellis/config.yaml`.
 *
 * Per-project source: each Trellis project records the marketplace it installed
 * from under `registry.spec.source`. dashboard A2 reads this to pick the right
 * upstream (github vs a self-hosted gitlab) per project — no global mapping.
 *
 * Lightweight line-scan (no YAML dep), mirroring project-scanner's config read.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readRegistrySource(projectPath: string): string | null {
  const configPath = join(projectPath, '.trellis', 'config.yaml');
  if (!existsSync(configPath)) return null;
  let raw: string;
  try {
    raw = readFileSync(configPath, 'utf-8');
  } catch {
    return null;
  }

  const lines = raw.split('\n');
  let inRegistry = false;
  let registryIndent = -1;
  let inSpec = false;
  let specIndent = -1;

  for (const line of lines) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    const content = line.trim();

    if (!inRegistry) {
      if (content === 'registry:') {
        inRegistry = true;
        registryIndent = indent;
      }
      continue;
    }

    // dedented back to/above the registry level → left registry section
    if (indent <= registryIndent) {
      inRegistry = false;
      inSpec = false;
      continue;
    }

    if (!inSpec) {
      if (content === 'spec:') {
        inSpec = true;
        specIndent = indent;
      }
      continue;
    }

    // inside spec — dedent means we left spec
    if (indent <= specIndent) {
      inSpec = false;
      continue;
    }
    const m = content.match(/^source:\s*(.+?)\s*$/);
    if (m && m[1]) {
      return m[1].replace(/^['"]|['"]$/g, '');
    }
  }
  return null;
}
