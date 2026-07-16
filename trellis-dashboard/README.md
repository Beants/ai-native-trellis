# Trellis Dashboard

跨业务项目的 Trellis 状态管理面板。聚合本机多个项目的 `.trellis/` 数据源，提供 task/phase/spec/worktree 的可视化视图。

## 系统要求

- macOS 14+
- Node.js ≥ 20
- pnpm ≥ 9
- git ≥ 2.30

## 快速开始

```bash
git clone <this-repo> trellis-dashboard
cd trellis-dashboard
pnpm install
pnpm start
```

启动后浏览器打开 `http://localhost:5173`。

- 前端：`http://localhost:5173`
- 后端：`http://localhost:3001`（占用时自动 +1 重试到 3010）
- 配置：`~/.trellis-dashboard/config.json`（首次启动自动创建）

首次启动时面板为空。打开 **Settings** 页添加项目路径，然后点 **Overview** 查看跨项目状态。

## 项目添加

1. 打开 Settings 页
2. 填项目名（如 `SCPAssistant`）和绝对路径（如 `/Users/xu/Documents/Hisense/SCPAssistant`）
3. 点 Add → Save
4. 回到 Overview，可见该项目卡片

**Worktree 发现**：每个主项目下，dashboard 自动发现：
- **Orca worktrees**：在主项目目录跑 `git worktree list`
- **Multica workspaces**：扫 `~/multica_workspaces_<server>/` 下匹配项目名的 workdir

在 Overview 顶部点 `↻ 刷新` 触发内容刷新；点 Settings 的 Multica 区可改工作目录根。

## 健康度评分

Overview 每个项目卡片显示健康度圆点（绿/黄/红）+ 文字摘要：

- **绿**：无超时 task（planning 超 7 天 或 in_progress 超 14 天）
- **黄**：1-2 个超时 task
- **红**：≥3 个超时 task

只看未归档 task。阈值常量在 `server/src/scanner/health.ts`，可按项目节奏调整。

## 时间线视图

nav 的"时间线"tab（`/timeline`）按 `createdAt` 倒序展示所有项目的全部 task（含归档）。支持时间范围筛选：全部 / 最近 30 天 / 90 天 / 365 天。分页 50/页。

## Spec 浏览器

在 Project Detail 的"规格"tab 点击 spec 条目跳转到 Spec Detail 视图，直接渲染 markdown（含 mermaid/KaTeX/GFM 表格），不需要 cd 到项目目录。

文件名安全校验：只允许 `[a-z0-9-]+\.md`，路径穿越返回 400。

## Workflow 版本检测

Project Detail 的「Workflow」tab 检测两层版本状态：

- **核心运行时**：`.trellis/` 下 workflow 运行时文件（`scripts/`/`agents/`/`workflow.md` 等）相对安装基线（`.template-hashes.json`）是否被本地修改；安装版本（`.version`）是否落后于 npm 最新发布版。
- **定制 workflow**：识别项目使用的 workflow（`native` / `tdd` / `ai-native-harness-dev` / …），并将其本地内容与 marketplace 上游逐文件 hash 对比。

结果有 10 分钟内存缓存，点「强制刷新」绕过。Overview 卡片显示聚合状态角标（最新／改／漂移／旧／?）。

**上游源（自动 per-project）**：每个项目 `.trellis/config.yaml` 的 `registry.spec.source` 决定它的上游——指向 gitlab（如公司 `gitlab-cloud.hisense.com/.../trellis-marketplace`）则走 **glab api**（复用本机 glab 认证读私有仓库，不存 token），指向 github 则走 raw fetch。读不到 registry 时回退全局默认。

**Settings → Marketplace**：可配全局默认源、本地路径（优先本地、零网络）、以及**代理**（仅 github raw 与 npm registry 用，如 `http://localhost:7890`；gitlab 走 glab，不受代理影响）。

## 跨项目知识检索

顶部搜索框跨所有接入项目检索三类来源：task（标题／描述／prd）、spec 正文（`.trellis/spec/**`）、journal（`.trellis/workspace/*/journal-*.md`）。结果按来源分组，可按 全部／任务／规格／日志 过滤；spec／journal 结果可跳转到对应视图。

## 趋势线

Overview 页底部展示"汇总趋势"折线图（visx），按月聚合所有项目的 task：
- **蓝色实线**：每月 created task 数
- **绿色虚线**：每月 completed task 数

悬停数据点显示该月的 created/completed 明细。

## 甘特图

Timeline 页支持"列表/甘特图"模式切换（右上 toggle）：
- 甘特图模式用 visx swimlane 渲染水平条形图
- 每条 = 一个 task 的 duration（createdAt → completedAt）
- 条颜色按 status：planning 黄 / in_progress 蓝 / completed 灰
- 按 project 分组（swimlane 行）
- 悬停显示 task title + status
- 支持时间范围筛选（全部/30/90/365 天）

## 配置

配置存储在 `~/.trellis-dashboard/config.json`：

```json
{
  "version": 1,
  "projects": [
    { "id": "scp", "name": "SCPAssistant", "path": "/abs/path", "hidden": false }
  ],
  "multica": { "workspacesRoot": "/Users/xu/multica_workspaces_desktop-api.multica.ai" },
  "refresh": { "autoRefresh": true, "intervalSeconds": 30 },
  "hiddenWorktrees": []
}
```

主路径编辑通过 Settings 页 UI，不需要手编 JSON。

## 开发

```bash
pnpm dev            # = pnpm start (前后端并发)
pnpm dev:server     # 仅后端
pnpm dev:web        # 仅前端
pnpm typecheck      # 全部类型检查
pnpm test           # 全部单元/组件测试
pnpm test:server    # 后端单测
pnpm test:web       # 前端组件测试
pnpm test:e2e       # Playwright E2E
pnpm test:coverage  # 覆盖率报告 (≥ 80%)
```

### 生成 1000 task 性能 fixture

```bash
cd e2e
npx tsx scripts/gen-perf-fixture.ts
```

### 目录结构

```
trellis-dashboard/
├── server/        Express 后端 + scanner
├── web/           Vite + React 19 前端
└── e2e/           Playwright + fixtures
```

## 故障排查

**端口冲突**：后端 3001 被占用会自动重试到 3010；如全占用，报错并提示在 `TRELLIS_DASHBOARD_API` 环境变量指定端口。

**Multica workspace 找不到**：在 Settings 检查 `Multica workspaces root` 是否指向你的 multica 工作目录（通常 `~/multica_workspaces_<server>/`）。

**项目显示 scan error**：项目路径必须有 `.trellis/` 子目录；不存在时卡片会标红并显示错误。

## 数据范围

- 支持写回：修改 task 状态（规划中/进行中/已完成）、创建新 task
- 读权限：所有项目的 `.trellis/` 目录
- 写权限仅限：`~/.trellis-dashboard/`（配置文件）+ 各项目 `.trellis/tasks/`（写回 task 状态/创建 task）
- 不依赖 multica CLI / server，纯本地文件系统
