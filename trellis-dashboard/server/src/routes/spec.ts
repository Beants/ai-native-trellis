import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { IndexCache } from '../scanner/index-cache.js';
import { ApiError } from '../lib/error.js';

const SAFE_PACKAGE = /^[a-z0-9-]+$/i;
const SAFE_FILENAME = /^[a-z0-9-]+\.md$/i;

export function handleSpecRequest(
  getCache: () => IndexCache,
  projectId: string,
  pkg: string,
  fileName: string,
): { projectId: string; package: string; fileName: string; content: string; filePath: string } {
  if (
    !SAFE_PACKAGE.test(pkg) ||
    !SAFE_FILENAME.test(fileName) ||
    pkg.includes('..') ||
    fileName.includes('..')
  ) {
    throw new ApiError('INVALID_SPEC_PATH', `Invalid package '${pkg}' or fileName '${fileName}'`);
  }

  const project = getCache().get(projectId);
  if (!project) {
    throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
  }

  const filePath = join(project.path, '.trellis', 'spec', pkg, fileName);
  if (!existsSync(filePath)) {
    throw new ApiError('NOT_FOUND', `Spec file '${pkg}/${fileName}' not found in project '${projectId}'`);
  }

  const content = readFileSync(filePath, 'utf-8');
  return { projectId, package: pkg, fileName, content, filePath };
}
