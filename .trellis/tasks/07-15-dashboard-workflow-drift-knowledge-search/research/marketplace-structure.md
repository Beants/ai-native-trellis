# Research: Trellis 版本/hash 机制与 marketplace 结构

> Phase 1.2 research 产出。修正了 `design.md` 里 A（workflow 版本漂移检测）的技术路径。

## 结论速览（改变了 A 的方案）

原 design 假设"逐文件对比上游 marketplace 同路径 hash"。研究**推翻**该假设：

- `.template-hashes.json` 不是与上游对比的清单，而是**安装时基线快照**，用途是检测"用户是否本地改过文件"。
- "workflow 源"不是远程 marketplace 仓库。marketplace（`mindfold-ai/marketplace`，本项目 submodule）是 `trellis init --template` 的模板市场（spec/skill/workflow），与 `.template-hashes.json` 跟踪的 CLI 运行时文件（`scripts/`/`agents/`/`workflow.md`）**不是同一批文件**。
- 真正的模板源 = CLI 包内置模板（`packages/cli/src/templates/`），随 npm 版本分发。

因此 A 的最优实现是两层、大部分离线：
1. **本地修改层**（纯本地）：基线 hash vs 当前内容 hash → 哪些文件被改过。
2. **版本层**（一次 npm fetch）：`.version` vs npm registry latest → 是否落后。

## 证据（代码引用）

### 1. `.template-hashes.json` 语义
`packages/cli/src/utils/template-hash.ts`
- `computeHash(content)` = `sha256(content.replace(/\r\n/g,"\n"))`（L42-45，CRLF→LF 归一，跨平台一致）
- 持久化 schema `{__version:2, hashes:{posixPath: sha256}}`（L110-117）
- `isTemplateModified(cwd, relPath, hashes)`（L186-212）：当前内容 hash ≠ 存储 hash → 用户改过；无存储 hash → 保守视为 modified
- 跟踪范围 `EXCLUDE_FROM_HASH`（L263-273）：排除 `.template-hashes.json`/`.version`/`.gitignore`/`.developer`/`workspace/`/`tasks/`/`.current-task`/**`.trellis/spec/`**/`.backup-`
  → 只跟踪 **workflow 运行时文件**（scripts/agents/workflow.md/config.yaml + 平台文件），正好是用户说的"workflow 各个文件"

### 2. `trellis update` 已有的三方漂移分析（现成参考）
`packages/cli/src/commands/update.ts` `analyzeChanges`（L947-1018）对每个 tracked path 用三个量分类：
- 存储 hash（安装基线）／当前内容 hash／CLI bundled 模板内容
- 结果桶：`unchanged`（已是最新）/`autoUpdateFiles`（用户没改但模板更新了）/`changedFiles`（用户改过）/`userDeletedFiles`
→ dashboard 的 A 本质是把 **`changedFiles`（本地修改）+ 版本对比** 可视化，不需要重造分析逻辑，复刻其判定即可。

### 3. 版本机制
- `.version`（单行，当前 `0.6.6`）= 安装时 CLI 版本（`updateVersionFile`，update.ts L1288-1291）
- npm latest：`getLatestNpmVersion`（update.ts L1307-1320）fetch `registry.npmjs.org/<PACKAGE_NAME>/latest`
- CLI 当前版本：`VERSION` 常量（`packages/cli/src/constants/version.ts`）

### 4. marketplace 与运行时文件无关
`marketplace/index.json`（本地 submodule，见 `.gitmodules`）：列 spec/skill/agent/workflow 模板，供 `trellis init --template` 用。
其 `agents/ specs/ skills/ workflows/` 目录 ≠ `.template-hashes.json` 跟踪的 `.trellis/scripts|agents|workflow.md`。
→ 不应用 marketplace 作 A 的对比源；用户口中的"workflow 源"实际指 CLI 安装源。

## dashboard 跨 workspace 限制
`trellis-dashboard/` 是独立 workspace（自带 `package.json`/`pnpm-workspace.yaml`，git untracked），**不能 import `packages/cli/src/templates/`**。
→ dashboard 须自行实现迷你版 `computeHash` + `loadHashes`（≈40 行），无法拿 CLI bundled 模板做逐字 diff（那需 fetch npm tarball 解包，留 v2）。

## "diff 时间"的可行近似
`.template-hashes.json` / `.version` 不含时间戳。用 `.trellis/.version` 文件 mtime ≈ 上次 `trellis update` 时间，作为"上次同步时间"近似。

## 修正后的 A 方案（落地，写入 design）
- **层 2 本地修改**：复刻 `computeHash`（CRLF→LF, sha256）+ 读 `.template-hashes.json`；遍历 tracked 路径集，对比基线 → `driftFiles`（`unmodified`/`modified`/`untracked`/`deleted`）。纯本地、无网络。
- **层 1 版本**：`.version` vs fetch npm latest → `versionStatus`（`latest`/`behind`/`unknown`）。离线降级，不阻塞。
- **不做**逐字内容 diff vs 最新模板（需 npm tarball 解包，v2）。

---

## 补充：定制 workflow 模型（A2）— 来自 `commands-workflow.md` spec + marketplace

> 用户澄清："不只看 trellis，还得看咱们定制的 workflow 的版本"。A 扩展为 A1（核心运行时，见上）+ A2（定制 workflow）。

### workflow 来源与安装
- **bundled**：`native`（CLI 内置，`packages/cli/src/templates/trellis/workflow.md` 是 source of truth）
- **marketplace**：`tdd` / `channel-driven-subagent-dispatch` / `ai-native-harness-dev`（`marketplace/workflows/<id>/workflow.md`）
- 选中写入 `.trellis/workflow.md`；**有 manifest 的 bundle**（如 `ai-native-harness-dev`，schema `version:1`，列 13 个 scripts + references + tests）把 assets 装到 `.trellis/workflows/<id>/`（见 `workflow-bundle.ts installWorkflowBundle`）

### 所有权/hash 契约（识别"用了定制 workflow"的信号）
- `native` → 写后**保留** `.trellis/workflow.md` 的 hash
- **非 native** → 写后**移除** `.trellis/workflow.md` 的 hash（user-managed）
→ `.template-hashes.json` 里 `.trellis/workflow.md` **有无 hash** = native vs 定制

### 版本模型（关键）
- **无显式版本号**：manifest 只有 schema `version:1`（非 workflow 版本），`index.json` workflow 条目也不带版本
- → "版本对不对" = **内容 hash 对比 marketplace 上游**（用户已确认）

### id 识别策略（优先级）
1. `.template-hashes.json` 有 `.trellis/workflow.md` hash → `native`
2. `.trellis/workflows/<id>/` 目录存在 → 目录名即 id（bundle 安装痕迹）
3. 对比 `.trellis/workflow.md` 内容 hash 与 marketplace 各 `workflow.md` → 匹配 id
4. 都不匹配 → `unknown`

### 上游源策略（用户已确认：本地优先 + 远程回退）
- dashboard config 加 `marketplace: { source: "gh:mindfold-ai/marketplace", localPath?: "/abs/path" }`
- `localPath` 配置且存在 → 读本地（快、离线）；否则 fetch `raw.githubusercontent.com/mindfold-ai/marketplace/main/...`
- 远程：fetch `index.json` 列 workflow ids + 各 `workflows/<id>/workflow.md` + manifest assets

### A2 对比范围
- `.trellis/workflow.md` vs 上游 `workflows/<id>/workflow.md`
- 若 manifest 存在：`.trellis/workflows/<id>/<asset.path>` vs 上游 `workflows/<id>/<asset.path>`（逐 asset）
