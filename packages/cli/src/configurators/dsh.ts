import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AI_TOOLS, type TemplateContext } from "../types/ai-tools.js";
import { ensureDir, writeFile } from "../utils/file-writer.js";
import {
  getCommandTemplates,
  getSkillTemplates,
} from "../templates/common/index.js";
import {
  collectSkillTemplates,
  replacePythonCommandLiterals,
  resolveBundledSkills,
  resolvePlaceholders,
  wrapWithSkillFrontmatter,
} from "./shared.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Configure DeepSeek Harness (dsh) by writing:
 * - .dsh/skills/ — every Trellis workflow entry point as a DSH skill
 *
 * DSH specifics:
 * - DSH is agent-capable (it can spawn sub-agents) but has NO hook system,
 *   so the workflow skills (brainstorm, before-dev, check, break-loop,
 *   update-spec) AND the session commands (start, continue, finish-work) are
 *   all shipped as model-invocable skills under `.dsh/skills/`. There is no
 *   session-start hook to auto-inject workflow context, so `trellis-start`
 *   must exist as a first-class skill the agent loads at session start.
 * - DSH has no file-based agent definitions; sub-agents are spawned through
 *   the `subagent` tool with a prompt. The `templates/dsh/skills/` directory
 *   carries DSH-adapted dispatch definitions (trellis-agent-*) that teach the
 *   main agent the exact prompt to pass.
 * - DSH's local skill provider scans `<project>/.dsh/skills/` (project rank)
 *   and `<project>/.agents/skills/`, so a plain directory write is enough —
 *   no hooks, no settings files.
 */

interface DshSkillFile {
  name: string;
  content: string;
}

/** Walk templates/dsh/skills/*.md → DSH agent dispatch skills. */
function getDshAgentSkills(): DshSkillFile[] {
  const skillsDir = path.join(__dirname, "..", "templates", "dsh", "skills");
  const skills: DshSkillFile[] = [];
  for (const entry of readdirSync(skillsDir)) {
    if (!entry.endsWith(".md")) continue;
    const name = entry.replace(/\.md$/, "");
    skills.push({
      name,
      content: replacePythonCommandLiterals(
        readFileSync(path.join(skillsDir, entry), "utf-8"),
      ),
    });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Resolve ALL common templates (commands + skills) as DSH skills.
 *
 * Unlike `resolveAllAsSkills`, `start` is NOT filtered out: DSH has no
 * session-start hook, so `trellis-start` is the agent's manual entry point.
 */
export function resolveDshSkills(ctx: TemplateContext): DshSkillFile[] {
  const templates = [...getCommandTemplates(), ...getSkillTemplates()];
  return templates.map((tmpl) => ({
    name: `trellis-${tmpl.name}`,
    content: wrapWithSkillFrontmatter(
      `trellis-${tmpl.name}`,
      resolvePlaceholders(tmpl.content, ctx),
    ),
  }));
}

/**
 * Collect all dsh template files that `trellis update` should track.
 * Shared by both `configureDsh` (init-time write) and
 * `collectPlatformTemplates.dsh` (update-time hash tracking) so the two
 * paths always agree on the exact file set.
 */
export function collectDshTemplates(): Map<string, string> {
  const files = new Map<string, string>();
  const ctx = AI_TOOLS.dsh.templateContext;
  for (const [filePath, content] of collectSkillTemplates(
    ".dsh/skills",
    resolveDshSkills(ctx),
    resolveBundledSkills(ctx),
  )) {
    files.set(filePath, content);
  }
  for (const skill of getDshAgentSkills()) {
    files.set(`.dsh/skills/${skill.name}/SKILL.md`, skill.content);
  }
  return files;
}

/**
 * Configure DeepSeek Harness at init time by writing the same file set
 * enumerated by `collectDshTemplates`.
 */
export async function configureDsh(cwd: string): Promise<void> {
  for (const [relPath, content] of collectDshTemplates()) {
    const absPath = path.join(cwd, relPath);
    ensureDir(path.dirname(absPath));
    await writeFile(absPath, content);
  }
}
