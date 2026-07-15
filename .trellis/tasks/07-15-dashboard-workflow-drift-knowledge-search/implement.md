# Implement: workflow 版本漂移检测 + 跨项目知识检索

> 所有 dashboard 命令在 `trellis-dashboard/` 下执行。A1/A2/B 各为独立回滚点。

## Step 0：前置 Research —— ✅ 已完成

结论见 `research/marketplace-structure.md`：A = A1（核心运行时：基线 hash + npm 版本）+ A2（定制 workflow：识别 id + 对比 marketplace 上游，本地优先/远程回退）。

---

## Phase A0：marketplace 上游源基础设施

- [ ] **A0a** `schemas/types.ts`：config 加 `marketplace: { source: string; localPath?: string }`（可选）。
- [ ] **A0b** `scanner/marketplace-source.ts`：
  - `resolveUpstreamFile(mp, workflowId, relPath): Promise<string|null>` — localPath 命中读本地；否则 fetch `raw.githubusercontent.com/.../workflows/<id>/<relPath>`。
  - `listWorkflowIds(mp): Promise<string[]>` — 本地读/远程 fetch `index.json` 取 type=workflow 的 id。
  - `readManifest(mp, id)` — 读 `workflows/<id>/manifest.json`（schema version 1，assets[].path）。
  - verify：`marketplace-source.test.ts` 覆盖本地命中 / 远程回退 / 离线 null / 路径穿越防护。
- [ ] **A0c** config-store 读写 `marketplace` 字段；Settings 页加 source + localPath 输入。
  - verify：`pnpm test:web` settings 组件测试。

## Phase A1：核心运行时检测

- [ ] **A1** `scanner/workflow-version.ts detectCoreRuntime(projectPath)`：
  - 读 `.version`（localVersion + stat mtime）+ `.template-hashes.json`（baselineHashes）。
  - 复刻 `computeHash`（CRLF→LF, sha256）；遍历 baselineHashes 套用 EXCLUDE 规则，读当前内容对比 → driftFiles（unmodified/modified/untracked/deleted）。
  - fetch npm latest → versionStatus。
  - verify：`workflow-version.test.ts` 覆盖四态 + version behind/latest/unknown（npm mock）。

## Phase A2：定制 workflow 检测

- [ ] **A2a** `detectCustomWorkflow(projectPath, mpConfig)`：
  - 识别 id：`.template-hashes.json` 有 `.trellis/workflow.md` hash → native；否则 `.trellis/workflows/<id>/` 目录 → id；否则 workflow.md 内容 hash 匹配 marketplace 各 workflow.md；否则 unknown。
  - 对比：`.trellis/workflow.md` vs 上游 `workflows/<id>/workflow.md`；有 manifest 则逐 asset 对比 `.trellis/workflows/<id>/<path>` vs 上游。
  - upstream 不可达 → `upstreamReachable=false`，driftFiles 标 unknown，不抛错。
  - verify：单测覆盖 native / marketplace(bundle) / marketplace(no-bundle 如 tdd) / unknown / upstream-unreachable。
- [ ] **A2b** `computeWorkflowVersion` 聚合 A1+A2 → `WorkflowVersionStatus` + `overall`。

## Phase A3：缓存 / route / 前端（A1+A2 合并）

- [ ] **A3a** `workflow-version-cache.ts`：projectId → {status, expireAt}，TTL 10min，force 绕过。verify：hit/miss/expire/force。
- [ ] **A3b** `routes/workflow-version.ts`：`GET /api/projects/:id/workflow-version?force=`。verify：含 force、未知项目 404。
- [ ] **A3c** `index.ts` 注册 route；`schemas/types.ts` 加 `WorkflowVersionStatus` / `CoreRuntimeStatus` / `CustomWorkflowStatus` / `FileDrift`。verify：`pnpm typecheck`。
- [ ] **A3d** 前端：`lib/api.ts` `fetchWorkflowVersion`；`project-detail` 加「workflow 版本」视图（core 区：版本+修改清单；workflow 区：id+上游可读+漂移清单；强制刷新）；overview 卡片 overall 角标。verify：`pnpm test:web`。

**Review gate A**：自查后交 `trellis-check`（执行-评估分离）。

---

## Phase B：跨项目知识检索

- [ ] **B1** `scanner/knowledge-search.ts`：`searchSpec` 扫 `.trellis/spec/**/*.md`；`searchJournal` 扫 `.trellis/workspace/*/journal-*.md`；返回 source/path/snippet。verify：spec/journal 命中、snippet 截取、空查询、路径穿越防护。
- [ ] **B2** 扩展 `routes/search.ts`：支持 `source` query；聚合 task+spec+journal；默认 all；截断 50。verify：各 source 过滤 + 聚合 + 上限 + 向后兼容。
- [ ] **B3** `schemas/types.ts`：`SearchResult` 加 `source`/`path`/可选 `taskId`。verify：`pnpm typecheck`。
- [ ] **B4** 前端：`GlobalSearch` 加 source filter + 分组；spec/journal 可跳转。verify：`pnpm test:web`。

**Review gate B**：自查后交 `trellis-check`。

---

## 收尾（Phase 3）

- [ ] `cd trellis-dashboard && pnpm typecheck && pnpm test && pnpm test:coverage`（≥80%）全绿。
- [ ] 更新 `trellis-dashboard/README.md` 功能章节。
- [ ] spec 更新（3.3）：新增 scanner/route 契约写入 `.trellis/spec/docs-site/frontend/` 或 trellis-core 对应 spec。
- [ ] `detect_changes`（GitNexus）确认变更范围符合预期，再 commit。

## Rollback Points

- A1、A2、B 各独立；A2 依赖 A1 scanner 骨架但逻辑独立，A2 失败可仅回滚 A2 前端展示。
