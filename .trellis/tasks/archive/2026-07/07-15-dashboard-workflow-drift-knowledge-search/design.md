# Design: workflow 版本漂移检测 + 跨项目知识检索

> WHAT 见 `prd.md`；本文是 HOW。A 经 Phase 1.2 research 定案为两个子检测，见 `research/marketplace-structure.md`。

## Scope & Boundaries

| Deliverable | 数据源 | 触发 | 进 IndexCache 全量 refresh？ |
|---|---|---|---|
| **A1 核心运行时** | `.version` + `.template-hashes.json`（核心文件）+ npm registry | 按需 endpoint + TTL 缓存 | 否 |
| **A2 定制 workflow** | `.trellis/workflow.md` + `.trellis/workflows/<id>/` + marketplace 上游（本地优先/远程回退） | 同 A（合并到一个 status） | 否（含网络） |
| **B 知识检索** | `.trellis/spec/**` + journal + task prd | 按需 search endpoint | 否 |

A1 与 A2 合并到**同一个** `WorkflowVersionStatus`（一次请求、一次前端视图），但内部各自计算。两者共享 `WorkflowVersionCache` + route + 前端面板。

## Research 已确认的关键事实

`research/marketplace-structure.md` 已落定，要点：
1. `.template-hashes.json` 是**安装基线快照**。`computeHash = sha256(content.replace(/\r\n/g,"\n"))`（`template-hash.ts:42`）。hash 只跟踪 workflow 运行时文件（`EXCLUDE` 排除 version/workspace/tasks/spec，`template-hash.ts:263`）。
2. **所有权契约**：native 保留 `.trellis/workflow.md` hash；非 native 移除它 → 有无 hash 即 native vs 定制（`commands-workflow.md`）。
3. 定制 workflow **无显式版本号** → 版本判定 = 内容 hash 对比 marketplace 上游。
4. marketplace 是定制 workflow 源（`workflows/<id>/`，可带 manifest bundle），**不是**核心运行时源。
5. dashboard 跨 workspace 不能 import `packages/cli`，自实现迷你 hash + 上游获取。

## Data Flow

### A（合并：A1 核心运行时 + A2 定制 workflow）

```
前端 project-detail「workflow 版本」视图 / overview 角标
  └─ TanStack Query  GET /api/projects/:id/workflow-version?force=0
       └─ routes/workflow-version.ts
            └─ WorkflowVersionCache.get(projectId, force)        // TTL 10min
                 └─ scanner/workflow-version.ts computeWorkflowVersion(projectPath, mpConfig)
                       ├─ A1 detectCoreRuntime(projectPath)
                       │     ├─ 读 .version → localVersion + mtime(lastSyncAt)
                       │     ├─ 读 .template-hashes.json → baselineHashes
                       │     ├─ 遍历 baselineHashes（套 EXCLUDE）读当前内容算 hash 对比 → driftFiles
                       │     └─ fetch npm latest → versionStatus
                       ├─ A2 detectCustomWorkflow(projectPath, mpConfig)
                       │     ├─ 识别 id（hash-present→native / bundle-dir / content-match / unknown）
                       │     ├─ 取上游：marketplace-source.ts resolveUpstream(id)  // 本地优先/远程回退
                       │     ├─ 对比 .trellis/workflow.md vs 上游 workflow.md
                       │     └─ 若有 manifest：逐 asset 对比 .trellis/workflows/<id>/ vs 上游
                       └─ 聚合 overall
                 → 缓存 + 返回
```

### B：知识检索（不变）

```
GET /api/search?q=..&source=all|task|spec|journal
  └─ routes/search.ts 扩展 → scanner/knowledge-search.ts (searchSpec + searchJournal) + 现有 task 匹配
  → 跨项目聚合 + 截断 50
```

## Contracts

### 类型（`schemas/types.ts`）

```ts
export interface WorkflowVersionStatus {
  projectId: string;
  core: CoreRuntimeStatus;          // A1
  workflow: CustomWorkflowStatus;   // A2
  lastSyncAt: string | null;        // .version mtime
  checkedAt: string;                // 本次检测 ISO
  overall: 'up-to-date' | 'core-modified' | 'workflow-drifted' | 'behind' | 'unknown';
  error?: string;
}

export interface CoreRuntimeStatus {
  localVersion: string | null;
  latestVersion: string | null;     // npm latest；null=离线
  versionStatus: 'latest' | 'behind' | 'ahead' | 'unknown';
  driftFiles: FileDrift[];          // baseline vs current
  modifiedCount: number;
}

export interface CustomWorkflowStatus {
  id: string;                       // 'native' | 'tdd' | 'ai-native-harness-dev' | ... | 'unknown'
  source: 'native' | 'marketplace';
  identifiedBy: 'hash-present' | 'bundle-dir' | 'content-match' | 'unknown';
  upstreamReachable: boolean;       // marketplace 上游是否拿到
  driftFiles: FileDrift[];          // current vs upstream
  driftCount: number;
}

// 通用 drift 项（A1 用 baseline/current；A2 用 current/upstream）
export interface FileDrift {
  path: string;
  baselineHash: string | null;      // A1: 安装基线
  currentHash: string | null;       // 当前内容
  upstreamHash: string | null;      // A2: marketplace 上游
  status: 'unmodified' | 'modified' | 'untracked' | 'deleted' | 'drifted' | 'upstream-only';
}

// 扩展 SearchResult（向后兼容，新增字段可选）
export interface SearchResult {
  projectId: string;
  taskId?: string;
  title: string;
  status?: string;
  source: 'task' | 'spec' | 'journal';
  matchedIn: string;
  snippet: string;
  path?: string;
}
```

`overall` 聚合：`workflow.driftCount>0` → `workflow-drifted`；否则 `core.modifiedCount>0` → `core-modified`；否则 `core.versionStatus==='behind'` → `behind`；否则 `up-to-date`；上游/npm 都不可达 → `unknown`。

### Config 扩展（`~/.trellis-dashboard/config.json`）

```jsonc
{
  "marketplace": {
    "source": "gh:mindfold-ai/marketplace",
    "localPath": "/Users/xu/Documents/Projects/ai-native-trellis/marketplace"  // 可选；存在则本地优先
  }
}
```

### API

| Method & Path | 说明 |
|---|---|
| `GET /api/projects/:id/workflow-version?force=1` | 返回 `{ status: WorkflowVersionStatus }`（含 core + workflow） |
| `GET /api/search?q=<kw>&source=all\|task\|spec\|journal` | 扩展现有；不传 `source` ⇒ `all`，向后兼容 |
| `GET/PUT /api/config` | 现有，扩展支持 `marketplace` 字段（Settings 页加输入框） |

## 新增文件

```
server/src/scanner/workflow-version.ts        // computeWorkflowVersion + detectCoreRuntime + detectCustomWorkflow
server/src/scanner/marketplace-source.ts      // 本地优先/远程回退的上游文件获取 + index/manifest 解析
server/src/scanner/workflow-version-cache.ts  // TTL 缓存
server/src/scanner/knowledge-search.ts        // searchSpec + searchJournal
server/src/routes/workflow-version.ts
server/test/workflow-version.test.ts          // core 四态 + workflow 各 id + upstream 不可达
server/test/marketplace-source.test.ts        // 本地命中/远程回退/离线
server/test/knowledge-search.test.ts
web/src/components/WorkflowVersionPanel.tsx    // project-detail 内嵌（core 区 + workflow 区）
（修改）web/src/components/GlobalSearch.tsx, web/src/routes/settings.tsx, web/src/lib/api.ts, web/src/types/api.ts, server/src/index.ts, server/src/scanner/config-store.ts, server/src/schemas/types.ts
```

## Tradeoffs

- **A2 上游本地优先 + 远程回退**：本项目（有 submodule）零网络、最快；其它机器远程 fetch，离线降级 `upstreamReachable=false`。代价：远程 fetch 有延迟（TTL 缓存 + 并发上限缓解）。
- **A2 不引入显式版本号体系**：用户已确认用内容 hash 对比。若日后 marketplace 加 version 字段，可平滑叠加（version 先判，再 hash 细查）。
- **A1+A2 合并到一个 status/请求**：前端一次拿到全貌；内部独立计算、独立降级（一处失败不影响另一处）。
- **B 不建倒排索引**：≤10 项目规模可接受；更大规模走 v2。
- **不复用 `packages/cli`**：独立 workspace，自实现迷你 hash + 上游获取（逻辑简单，有 CLI 参考可循）。

## Compatibility

- 现有 `GET /api/search` 行为保留（不传 `source` → `all`，含 task）。
- config 新增 `marketplace` 字段为可选；旧 config 无此字段时走纯远程 fetch。
- `types.ts` 新增字段为可选或新枚举值，不破坏现有反序列化。
- 新增 endpoint 独立，不影响 `IndexCache` 全量 refresh 性能。

## Rollout / Rollback

- 纯新增；回滚 = 移除新增 route 注册 + 前端入口 + types 新增字段 + config 字段。
- A1、A2、B 可分别上线/回滚（A2 依赖 A1 的 scanner 骨架但逻辑独立；B 完全独立）。
