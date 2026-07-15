import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import type { PlanReadiness } from '../schemas/types.js';

export function parsePlanReadiness(taskDir: string): PlanReadiness {
  const planStatePath = join(taskDir, 'plan-state.yaml');
  const selfCheckPath = join(taskDir, 'plan-self-check.md');

  let status: string | null = null;
  let selfCheckPassed = false;
  let specFreezeConfirmed = false;

  if (existsSync(planStatePath)) {
    const raw = readFileSync(planStatePath, 'utf-8');
    status = extractYamlValue(raw, 'status');
    selfCheckPassed = extractYamlBool(raw, 'self_check_passed');
    specFreezeConfirmed = extractYamlBool(raw, 'spec_freeze_confirmed');
  }

  if (existsSync(selfCheckPath)) {
    const raw = readFileSync(selfCheckPath, 'utf-8');
    if (/status:\s*`?pass`?/i.test(raw) || /self_check_passed:\s*true/i.test(raw)) {
      selfCheckPassed = true;
    }
  }

  return {
    status,
    sourceIndexReady: existsSync(join(taskDir, 'source-index.md')),
    prdReady: existsSync(join(taskDir, 'prd.md')),
    designReady: existsSync(join(taskDir, 'design.md')),
    implementReady: existsSync(join(taskDir, 'implement.md')),
    selfCheckPassed,
    specFreezeConfirmed,
  };
}

function extractYamlValue(raw: string, key: string): string | null {
  const m = raw.match(new RegExp(`^${key}:\\s*"?(\\w+)"?`, 'm'));
  return (m && m[1] ? m[1] : null) as string | null;
}

function extractYamlBool(raw: string, key: string): boolean {
  const m = raw.match(new RegExp(`^\\s*${key}:\\s*(true|false)`, 'm'));
  return !!(m && m[1] === 'true');
}
