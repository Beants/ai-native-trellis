# Trellis Dashboard 架构决策与经验教训

> 基于 AINativeDevProcess/trellis-dashboard 开发全过程（26 commits, 6002 行代码, 140 测试）

---

## 1. 架构决策

### 1.1 Markdown 渲染：react-markdown > TipTap（只读场景）

TipTap 是富文本编辑器，在只读 markdown 渲染场景有 3 个问题：
- readonly 模式剥 class（`<pre><code class="language-mermaid">` → `<pre><code>`）
- tiptap-markdown v0.8 不兼容 TipTap v3（peer dep 要求 `@tiptap/core ^2`）
- schema 限制 raw HTML（mermaid div 被转回 code block）

**决策**：只读 markdown 渲染用 `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` + `rehype-highlight`。TipTap 留给需要编辑能力的场景。

### 1.2 图表库：visx > 专用甘特图库

| 库 | 问题 |
|---|---|
| gantt-task-react | 4 年没更新，peer `react@^18` only |
| dhtmlx-gantt | 168KB gzip，React wrapper 商业授权 |
| frappe-gantt | vanilla JS，React wrapper 只有 403 downloads/wk |

**决策**：visx v4（Airbnb，React 19 stable，15KB tree-shakeable，AI 训练数据丰富）。读只 swimlane 用 `@visx/scale` + `@visx/shape` + `@visx/axis`，约 150 LOC。

### 1.3 Express 5 Router 嵌套参数

Express 5 的 `app.use('/api/projects/:projectId/spec', router)` **不会**自动把 `:projectId` 传给子 Router 的 `req.params`（与 Express 4 行为不同）。

**解决方案**：改用 `app.get('/api/projects/:projectId/spec/:package/:fileName', handler)` 直接注册，或用函数式 `handleSpecRequest(getCache, req.params.projectId!, ...)`。

### 1.4 测试 Config 隔离

`createApp(initialConfig?: Config)` — 当传入 `initialConfig` 时，`setConfig` 跳过 `saveConfig`（零磁盘写入）。测试期间不会污染 `~/.trellis-dashboard/config.json`。

配合 `vitest globalSetup` 设置 `TRELLIS_DASHBOARD_CONFIG` 环境变量指向临时文件 + `LOG_LEVEL=silent` 静默 broken-task fixture 的 WARN 日志。

---

## 2. UI/UX 规范（基于 6 产品行业调研）

### 2.1 主页不放图表

调研 Linear / Sentry / GitHub Projects / Vercel / ClickUp / Notion：**6/6 产品主页都是行动列表，不是数据大屏**。图表/分析全部移到二级页面（Linear Dashboards、Sentry Dashboards、GitHub Insights）。

### 2.2 渐进式披露（三层信息架构）

| 层 | 内容 | 位置 |
|---|---|---|
| L1 Status | 需要立即注意的（3-5 项） | 顶部，空则不显示 |
| L2 Context | 为什么会这样（趋势、对比） | 折叠或次屏 |
| L3 Detail | 深挖（表格、原始数据） | drilldown 页 |

### 2.3 空状态是设计的一部分

每个空状态需要：icon + 文案 + CTA（如"添加项目"按钮），不能是白屏或 "No data"。

### 2.4 乐观更新

先改 UI 后等 API，失败回滚 + Toast 通知。用 TanStack Query 的 `setQueryData` 做乐观更新 + catch 回滚。

### 2.5 其他规范

- emoji 不当 icon（用 lucide-react SVG）
- 8px 间距系统（space-y-6/gap-3/gap-2）
- `rounded-xl` + `border-neutral-200 dark:border-neutral-800` 统一卡片
- `backdrop-blur` sticky header

---

## 3. Trellis 数据层

### 3.1 archive 月份桶

`task.py archive` 按月分桶 `tasks/archive/2026-07/<task-id>/`。scanner 必须递归 `globSync('**/task.json')`，不能用一级 `readdirSync`。active 和 archive 用 `isSubpath()` 区分避免重复。

### 3.2 task.json 无 updatedAt

task.json schema 字段：`id, name, title, ..., createdAt, completedAt`。没有 `updatedAt`。最近活跃时间 = `.trellis/tasks/**/*` 的 max(mtime)，由扫描层计算。

### 3.3 task.id ≠ 目录名

- fixture：`01-task-in-progress`（目录名）但 task.json `id = "task-in-progress"`
- SCP：`2026-07/07-01-xxx`（三级嵌套）但 task.json `id = "xxx"`
- `findTaskDirByTaskId` 必须用 glob 遍历所有 `task.json`，匹配 `json.id` 或 `json.name`

### 3.4 Worktree 发现机制

| 类型 | 发现方式 |
|---|---|
| Orca | 主仓库 `git worktree list --porcelain` |
| Multica | 扫 multica workdir（独立 bare cache，主仓库不可见） |

两者都是 git worktree，但关联方式不同。Multica 路径含 uuid，按 `project-name` 精确匹配（不用子串）。

---

## 4. 开发流程教训

### 4.1 Legacy OMO ultrawork loop 验证器格式不匹配

> Historical decision evidence only. The current workflow no longer uses this
> agent or promise-tag loop contract.

验证器期望 Oracle 输出 `<promise>VERIFIED</promise>` XML 标签，但 Oracle 安全策略把此格式识别为 prompt injection 并拒绝。循环无法自动退出，需 Ctrl+C 或 `/cancel-ralph`。

### 4.2 Vitest + jsdom 不支持 ResizeObserver

`@visx/responsive` 的 `ParentSize` 使用 `ResizeObserver`，jsdom 不提供。测试需 mock：
```ts
vi.mock('@visx/responsive', () => ({
  ParentSize: ({ children }) => children({ width: 600, height: 200 }),
}));
```

### 4.3 Playwright webServer 复用

手动启动 server + web 后跑 Playwright test 更稳定（`reuseExistingServer: !CI`）。让 Playwright 自己启 webServer 在 macOS 上偶尔 timeout（pnpm 解析路径 + tsx 编译链路长）。

### 4.4 server dev 用 `tsx` 不用 `tsx watch`

`tsx watch` 在 concurrently 下反复 "Process didn't exit in 5s. Force killing..."。改用一次性 `tsx src/index.ts`（后端不靠 HMR，前端走 Vite HMR）。

---

## 5. 技术栈最终选型

| 层 | 选型 | 理由 |
|---|---|---|
| 前端框架 | React 19 | 并发渲染 |
| 客户端状态 | Zustand | 轻量 store |
| 服务端数据 | TanStack Query | 缓存 + 轮询 + 乐观更新 |
| 表格 | TanStack Table | 筛选/排序/分页 |
| 样式 | Tailwind CSS v4 + shadcn/ui | 实用优先 |
| Markdown | react-markdown 全家桶 | 只读渲染（不用 TipTap） |
| 图表 | visx v4 | React 19 stable, 15KB |
| 类型 | TypeScript 5.9 严格模式 | parse-don't-validate |
| Lint | oxlint | 0 warnings |
| 后端 | Express 5 + Zod | 薄后端 |
| 测试 | Vitest + Playwright | 单元 + E2E |
