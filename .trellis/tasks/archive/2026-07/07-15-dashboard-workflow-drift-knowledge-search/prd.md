# Dashboard: workflow 版本漂移检测 + 跨项目知识检索

## Problem Statement（问题陈述）

当前 `trellis-dashboard` 聚合多个项目的 task / spec / health 状态，但缺两个能力：

1. **workflow 状态不可见（两层）**：
   - **核心运行时**（`.trellis/scripts/`、`agents/`、`workflow.md`、平台配置）相对于安装基线是否被本地修改、安装版本是否落后于最新发布版——无从查看。
   - **定制 workflow**（咱们发布到 marketplace 的 `native`/`tdd`/`ai-native-harness-dev`/`channel-driven` 等）——一个项目用了哪个定制 workflow、其本地内容是否与 marketplace 上游一致，无从查看。
   开发者只能手动跑 `trellis update` / 逐文件 diff 才知道。
2. **跨项目知识检索只覆盖 task**。现有 `GlobalSearch` 只搜 task 标题/描述/prd；`.trellis/spec/**/*.md` 与 `journal-*.md` 都搜不到，知识散落各项目。

> 经 Phase 1.2 research 确认（`research/marketplace-structure.md`）：核心运行时与定制 workflow 是两套机制——前者靠安装基线 hash + npm 版本，后者靠内容对比 marketplace 上游（无显式版本号）。

## Success Metrics（成功指标）

- **workflow 检测**：overview/project-detail 一眼看到 overall 状态（`up-to-date` / `core N modified` / `workflow drifted` / `behind vX` / `unknown`）。本地计算（A1 基线、A2 本地 marketplace）命中 P95 < 300ms；含 npm + 远程 marketplace fetch 的首次对比 P95 < 2.5s。
- **知识检索**：结果覆盖 task + spec + journal，关键词命中的文件出现在前 50 条内；单次查询（≤10 项目）P95 < 500ms。
- **质量**：新增后端模块单测覆盖率 ≥ 80%。

## User Stories（用户故事）

- 作为维护多个 trellis 项目的开发者，我想在 dashboard 一眼看到每个项目：核心运行时是否被本地改过/版本是否落后，以及用的是哪个定制 workflow、是否与 marketplace 上游一致。
- 作为开发者，我想点进项目看到**具体哪些文件状态异常**（核心修改清单 + workflow 漂移清单 + 落后版本号 + 上次同步时间），判断该 `trellis update` / `trellis workflow` 还是有意保留。
- 作为开发者，我想在全局搜索框输入技术概念，跨所有项目搜到 spec / task prd / journal 并按来源分组。

---

## Deliverable A：workflow 版本漂移检测（A1 核心 + A2 定制 workflow）

### A1 核心运行时 — Acceptance Criteria

- [ ] 返回 `core`：`localVersion`、`latestVersion`、`versionStatus`（latest/behind/ahead/unknown）、`driftFiles`（baseline/current hash + status）、`modifiedCount`。
- [ ] **本地修改层**（纯本地）：以 `.template-hashes.json` 基线 hash 为准，套用与 CLI 一致的 EXCLUDE 规则，逐路径对比当前内容 hash（`computeHash = sha256(CRLF→LF)`），标 modified/untracked/deleted。
- [ ] **版本层**：`.version` vs npm registry latest（一次 fetch）→ latest/behind/ahead/unknown；离线降级不阻塞。

### A2 定制 workflow — Acceptance Criteria

- [ ] 返回 `workflow`：`id`（native/tdd/ai-native-harness-dev/…/unknown）、`source`、`identifiedBy`（hash-present/bundle-dir/content-match/unknown）、`upstreamReachable`、`driftFiles`、`driftCount`。
- [ ] **id 识别**：`.template-hashes.json` 有 `.trellis/workflow.md` hash → native；否则 `.trellis/workflows/<id>/` 目录 → id；否则 workflow.md 内容 hash 匹配 marketplace 各模板；否则 unknown。
- [ ] **内容漂移**：本地 `.trellis/workflow.md`（+ 有 manifest 时 `.trellis/workflows/<id>/` 各 asset）内容 hash 对比 marketplace 上游 `workflows/<id>/` 同路径文件 → drift。
- [ ] **上游源**：本地 marketplace 路径（Settings 可配）优先；无配置/路径不存在时回退远程 fetch `raw.githubusercontent.com/mindfold-ai/marketplace`；不可达 → `upstreamReachable=false`，不阻塞其它部分。

### A 公共 — Acceptance Criteria

- [ ] 单次请求返回合并 `WorkflowVersionStatus`（core + workflow + overall + checkedAt + lastSyncAt）。
- [ ] 内存 TTL 缓存（默认 10 分钟）+ `force=1` 强制刷新。
- [ ] 前端 project-detail「workflow 版本」视图（core 区 + workflow 区 + 强制刷新）；overview 卡片 overall 角标。

## Deliverable B：跨项目知识检索 — Acceptance Criteria

- [ ] 结果带 `source`（task | spec | journal），跨所有可见项目聚合。
- [ ] spec 覆盖 `.trellis/spec/**/*.md` 正文；journal 覆盖 `.trellis/workspace/*/journal-*.md`。
- [ ] 含 `snippet`、`projectId`、`path`（spec/journal 可跳转）。
- [ ] 前端 `GlobalSearch` 支持 source 过滤（全部/task/spec/journal）+ 分组。
- [ ] 单次查询上限 50，P95 < 500ms（≤10 项目）。

---

## Non-Goals（不做的事）

- **不做"一键更新/切换"写操作**（dashboard 只读）；更新/切换走 CLI。
- **不为 marketplace 引入显式 workflow 版本号体系**（用户已确认用内容 hash 对比；未来可叠加）。
- **不做与最新版核心模板的逐字 diff**（需 npm tarball 解包，v2）。
- **不做语义化 AI 检索 / 向量召回**；关键词子串匹配。
- **不引入重型全文搜索引擎**；沿用 `readFileSync` 按需匹配。
- **不为检测引入后台定时任务**；沿用前端 TanStack Query 轮询。
- **不替换现有 task-only search**；扩展并保持向后兼容（不传 `source` ⇒ `all` 含 task）。

## Constraints（约束）

- 现有技术栈内实现：Express + 纯函数 scanner + React 19 + TanStack Query + zustand，不引入新框架。
- 后端单测 / 前端组件测试覆盖率 ≥ 80%。
- 只读权限：不修改接入项目文件；写权限仅限 `~/.trellis-dashboard/`。
- A1 版本层依赖公网 npm registry；A2 远程回退依赖公网 raw.githubusercontent；离线必须降级而非报错。本地修改层 + 本地 marketplace 路径纯本地、无需网络。
- `trellis-dashboard/` 与 `packages/cli/` 独立 workspace，不跨包复用 CLI 代码；自实现迷你 hash + 上游获取（有 CLI 参考可循）。
