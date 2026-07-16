# Implement: marketplace 多源 + 代理支持

> dashboard 命令在 `trellis-dashboard/` 下。串行跑 test。Step 0 已验证（见 design）。

## Phase 1：source 解析 + registry 读取

- [ ] **1a** `scanner/registry-source.ts`：`readRegistrySource(projectPath)` — 行扫描 `.trellis/config.yaml` 的 `registry:` → `spec:` → `source:`，返回 url 或 null。
  - verify：`registry-source.test.ts`（有 registry / 无 / 残缺）。
- [ ] **1b** `marketplace-source.ts parseMarketplaceSource` 扩展：支持自托管 gitlab host（`https://<host>/<group>/<repo[.git]>`，host≠github.com）+ `gitlab.com`，返回 `{ provider:'gitlab', host, group, repo, ref }`；github 保持 `{ provider:'github', ... }`。
  - verify：`marketplace-source.test.ts` 加 gitlab host / gitlab.com / github 各例。

## Phase 2：fetch backend 分流（github raw+proxy / gitlab glab）

- [ ] **2a** `marketplace-source.ts` 新增 `glabApiRaw(host, group, repo, filePath, ref)`：`execFile('glab', ['api','--hostname',host, \`projects/${encGroup}%2F${repo}/repository/files/${encPath}/raw?ref=${ref}\`])` → stdout；filePath 的 `/`→`%2F`；超时/失败 → null。
- [ ] **2b** `resolveUpstreamFile` / `listWorkflowTemplates` / `readManifest`：localPath 优先；否则按 `provider` 分流（github→`fetchText(rawUrl, proxy)`，gitlab→`glabApiRaw(...)`）。签名加 `proxy?`。
- [ ] **2c** `fetchText(url, proxy?)` 用 undici `ProxyAgent`（仅 github）。
  - verify：`marketplace-source.test.ts` 加 gitlab glab 路径（mock execFile）+ github proxy 路径（mock fetch）。

## Phase 3：detectCustomWorkflow 用项目源

- [ ] **3a** `detectCustomWorkflow(projectPath, globalMp)`：`projSource = readRegistrySource(projectPath)`；`mp = projSource ? { source: projSource, localPath?, proxy? } : globalMp`；resolveUpstreamFile 传 `mp.proxy`。
- [ ] **3b** `CustomWorkflowStatus` 加 `sourceProvider` / `sourceHost`（从 parseMarketplaceSource 填）。
- [ ] **3c** `fetchLatestNpmVersion(proxy?)`（A1 npm 走代理）。
  - verify：`workflow-version.test.ts` 加项目 registry→gitlab 场景（mock glab）。

## Phase 4：config + 前端

- [ ] **4a** `schemas/types.ts`：`MarketplaceConfigSchema` 加 `proxy: z.string().optional()`；defaultConfig 不变。
- [ ] **4b** Settings 加「代理」输入（`marketplace.proxy`，placeholder `http://localhost:7890`，说明仅 github/npm）。
- [ ] **4c** WorkflowVersionPanel 显示 `sourceProvider`/`sourceHost`（如 `gitlab · gitlab-cloud.hisense.com`）。
  - verify：web 组件测试。

## 收尾（Phase 3）

- [ ] `pnpm typecheck` + server/web 串行 test + lint 全绿；新模块 coverage ≥ 80%。
- [ ] 手动验证：dashboard 配 `marketplace.proxy=http://localhost:7890` + 添加 SCPAssistant → A2 从 gitlab（glab）读 ai-native-harness-dev 上游；github 项目走代理。
- [ ] 更新 `trellis-dashboard/README.md`（多源 + proxy + glab 说明）。
- [ ] trellis-check 验收 → commit（trellis-dashboard 已 tracked，git add 改动文件）。

## Rollback Points

- Phase 1/2/3/4 各独立；Phase 2 gitlab 分流失败不影响 github（raw+proxy）；glab 未装时 gitlab 降级 unknown。
