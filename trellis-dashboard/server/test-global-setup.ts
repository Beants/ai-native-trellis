import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export default function setup() {
  const tmpDir = mkdtempSync(join(tmpdir(), 'tdash-test-config-'));
  const configPath = join(tmpDir, 'config.json');
  writeFileSync(
    configPath,
    JSON.stringify({
      version: 1,
      projects: [],
      multica: { workspacesRoot: '/tmp/non-existent-multica' },
      refresh: { autoRefresh: false, intervalSeconds: 60 },
      hiddenWorktrees: [],
    }),
    'utf-8',
  );

  process.env.TRELLIS_DASHBOARD_CONFIG = configPath;
  process.env.LOG_LEVEL = 'silent';

  return () => {
    delete process.env.TRELLIS_DASHBOARD_CONFIG;
  };
}
