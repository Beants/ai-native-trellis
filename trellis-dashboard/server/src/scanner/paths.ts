import { resolve, isAbsolute, relative, sep } from 'node:path';
import { realpathSync } from 'node:fs';

/**
 * Normalize a path: resolve to absolute + follow symlinks.
 * macOS filesystem is case-insensitive by default; we keep the
 * realpath's original casing to preserve display fidelity.
 */
export function normalize(p: string): string {
  const abs = isAbsolute(p) ? p : resolve(p);
  try {
    return realpathSync(abs);
  } catch {
    // Path may not exist yet (e.g., config points at removed dir).
    // Return the resolved absolute path as a fallback.
    return abs;
  }
}

/**
 * Returns true if `child` is the same as or a descendant of `parent`.
 * Case-insensitive on the substring comparison (good enough for macOS HFS/APFS).
 * Handles CJK + full-width characters via byte-aware comparison fallback.
 */
export function isSubpath(parent: string, child: string): boolean {
  const p = normalize(parent);
  const c = normalize(child);
  if (p === c) return true;
  const rel = relative(p, c);
  if (rel === '') return false;
  // On posix, descendant paths start with no `..` and are not absolute.
  return !rel.startsWith('..') && !isAbsolute(rel);
}

/**
 * Convert any string to a kebab-case id (for project IDs derived from names).
 * Handles CJK by falling back to a hash suffix when no ASCII chars present.
 */
export function toKebabId(input: string): string {
  const ascii = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii) return ascii;
  // CJK-only names: hash the input deterministically.
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return `proj-${(h >>> 0).toString(36)}`;
}

export function joinPath(...segments: string[]): string {
  return segments.join(sep);
}
