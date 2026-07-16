# Dashboard: marketplace 多源（github + gitlab）+ 代理支持

## Problem Statement（问题陈述）

当前 dashboard 的 workflow 检测（上个 task 的 A2）用**单一全局 marketplace 源**（`gh:mindfold-ai/marketplace`），且 `fetch` 不走代理。实际问题：

1. 接入项目的 marketplace 源**各不相同**。SCPAssistant 的 `.trellis/config.yaml` 记录 `registry.spec.source = https://gitlab-cloud.hisense.com/ai-engineering-practices/trellis-marketplace.git`（公司自托管 GitLab）；别的项目可能用 github。全局单 source → 检测用错上游。
2. github（`raw.githubusercontent.com`）与 npm registry 在用户网络下**需走代理 7890**；GitLab 自托管在内网**直连**。当前 `fetch` 不读代理 → github 上游全超时（实测 HTTP 000）。

## Success Metrics（成功指标）

- registry 指向 gitlab 的项目（如 SCPAssistant），A2 能从 gitlab 拉到 `ai-native-harness-dev` 上游并比对；github 项目同理。
- 配 github 代理 7890 后，`raw.githubusercontent.com` 与 `registry.npmjs.org` 的 fetch 走代理、不超时；gitlab 内网直连不被拖慢。
- 上游不可达仍降级 `upstreamReachable=false`，不阻塞 A1。
- 新增/改动模块单测覆盖率 ≥ 80%。

## User Stories（用户故事）

- 作为维护多源项目的开发者，我想 dashboard 自动识别每个项目用的 marketplace 源（github / 公司 gitlab），用对应源比对定制 workflow，无需我逐项配。
- 作为国内网络下的开发者，我想配一次 github 代理（7890），dashboard 访问 github marketplace 与 npm 就走代理；公司 gitlab 内网直连不受影响。

## Acceptance Criteria

- [ ] A2 优先从项目 `.trellis/config.yaml` 的 `registry.spec.source` 读上游源；读不到回退 dashboard 全局 marketplace 配置。
- [ ] `marketplace-source.ts` 支持自托管 GitLab（`https://<host>/<group>/<repo>`）的 raw URL（`/<group>/<repo>/-/raw/<ref>/<path>`），与现有 gh/github 共存。
- [ ] fetch 支持 **per-source 代理**：dashboard config 可给源配 `proxy`（如 github `http://localhost:7890`），用 `undici` `ProxyAgent`；未配则直连。A1 的 npm fetch 同样走代理。
- [ ] 配置入口：Settings 配置默认 github 源 + 代理（per-project 源从项目 config 自动读）。
- [ ] gitlab/github 源各自不可达时降级，互不影响、不阻塞 A1。
- [ ] 兼容：现有 `marketplace: { source, localPath }` 配置继续可用（不破坏已 commit 的单源行为）。

## Non-Goals（不做的事）

- **不做 GitLab 私有仓库的 token/认证 UI**：自托管 gitlab 若需认证，依赖本机 git credential 或公开仓库；token 管理 v2。
- **不改 A1 核心检测逻辑**（基线 hash + npm 版本），只让 npm fetch 走代理。
- **不引入 gitlab CLI / 复杂 registry 解析**；沿用最小 raw fetch + 本地优先。
- **不做 workflow id → 源硬编码映射表**；归属靠项目自己的 registry source。

## Constraints（约束）

- 现有 dashboard 技术栈（Express + 纯函数 scanner + React 19 + TanStack Query），Node 内置 `undici` 做代理（不加依赖）。
- 后端单测覆盖率 ≥ 80%。
- 只读检测，不写接入项目。
- gitlab 自托管 host 形如 `gitlab-cloud.hisense.com`，需通用支持任意自托管 GitLab host。
- `trellis-dashboard/` 与 `packages/cli/` 独立 workspace，不跨包复用 CLI 的 `parseRegistrySource`（可参考其自托管 host 逻辑）。
