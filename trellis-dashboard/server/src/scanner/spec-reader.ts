import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { SpecIndex, SpecIndexEntry } from '../schemas/types.js';
import { logger } from '../lib/logger.js';

/**
 * Read all spec package indexes under `.trellis/spec/`.
 * Each subdirectory (e.g. `guides/`, `frontend/`, `backend/`) should
 * contain an `index.md` with a table of entries.
 *
 * Parsing strategy: extract markdown table rows whose first cell is a
 * link `[Title](./path.md)`. Falls back to a simple "first H1 + section
 * headings" if no table is found.
 */
export function readSpecIndexes(specDir: string): SpecIndex[] {
  if (!existsSync(specDir)) return [];

  let packages: string[];
  try {
    packages = readdirSync(specDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch (err) {
    logger.warn({ specDir, err }, 'failed to read spec dir');
    return [];
  }

  return packages
    .map((pkg) => readPackageIndex(specDir, pkg))
    .filter((s): s is SpecIndex => s !== null);
}

function readPackageIndex(specDir: string, pkg: string): SpecIndex | null {
  const indexPath = join(specDir, pkg, 'index.md');
  if (!existsSync(indexPath)) return null;

  let raw: string;
  try {
    raw = readFileSync(indexPath, 'utf-8');
  } catch (err) {
    logger.warn({ path: indexPath, err }, 'failed to read spec index');
    return null;
  }

  const title = extractTitle(raw, pkg);
  const entries = extractTableEntries(raw, join(specDir, pkg));

  return { package: pkg, title, entries };
}

function extractTitle(md: string, fallback: string): string {
  const m = md.match(/^#\s+(.+)$/m);
  return m && m[1] ? m[1].trim() : fallback;
}

/**
 * Extract entries from markdown tables. Pattern:
 * | [Title](./path.md) | description | ... |
 */
function extractTableEntries(md: string, pkgDir: string): SpecIndexEntry[] {
  const entries: SpecIndexEntry[] = [];
  const linkRe = /\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|?\s*([^\n|]*)/;
  for (const line of md.split('\n')) {
    if (!line.includes('|')) continue;
    if (line.trim().startsWith('|--') || line.trim().startsWith('| --')) continue;
    if (line.trim().startsWith('| ')) {
      // Skip header-only rows (no link)
      const m = line.match(linkRe);
      if (m && m[1] && m[2]) {
        entries.push({
          title: m[1].trim(),
          path: join(pkgDir, m[2].trim()),
          description: (m[3] ?? '').trim(),
        });
      }
    }
  }
  return entries;
}
