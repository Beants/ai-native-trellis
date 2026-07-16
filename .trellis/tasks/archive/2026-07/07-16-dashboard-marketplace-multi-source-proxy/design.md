# Design: marketplace 多源（github + gitlab）+ 代理支持

> WHAT 见 `prd.md`；本文是 HOW。Step 0 已验证（见下）。

## Step 0 已验证 ✅

1. **gitlab `trellis-marketplace` 结构 = 同 github**：`index.json`（`{version, templates:[{id,type,path,manifest?}]}`）+ `workflows/<id>/workflow.md` + 可选 `manifest.json`。实测 glab api 返回的 index.json 与 mindfold-ai/marketplace 同构。
2. **访问方式 = glab api**：本地 `glab 1.103.0` 已登录 `gitlab-cloud.hisense.com`（maxu8，token 就绪）。`glab api --hostname <host> "projects/<group>%2F<repo>/repository/files/<path>/raw?ref=<ref>"` 能读私有仓库文件。
3. **workflow 源 = `registry.spec.source`**：SCPAssistant registry 指向该 trellis-marketplace（含 spec+workflow），bundle `ai-native-harness-dev` 同源。

## 核心洞察

每个项目的 `.trellis/config.yaml` 已记录它用的 marketplace 源（`registry.spec.source`）。A2 **从项目读源**（per-project），dashboard config 只配 github 代理 + 可选本地路径/全局回退。

## Fetch backend 分流（`marketplace-source.ts`）

按 `parseMarketplaceSource` 返回的 `provider` 分流。**本地 `localPath` 优先**（所有 provider）；否则：

| provider | 远程读法 | 代理 |
|---|---|---|
| `github` | raw fetch `https://raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>` | 走 `proxy`（undici ProxyAgent，如 `http://localhost:7890`） |
| `gitlab` | `glab api --hostname <host> "projects/<group>%2F<repo>/repository/files/<encpath>/raw?ref=<ref>"` subprocess（复用 glab 认证） | 不需（glab 自管网络/认证） |

- `glabApiRaw(host, group, repo, filePath, ref)`：`execFile('glab', [...])` 取 stdout；filePath 的 `/` 编码为 `%2F`；失败/超时 → null（降级）。
- `resolveUpstreamFile` / `listWorkflowTemplates` / `readManifest` 内部按 provider 选 backend；签名加 `proxy?`（仅 github 用）。

## Source 解析（扩展 `parseMarketplaceSource`）

| 输入 | provider | 关键字段 |
|---|---|---|
| `gh:owner/repo[#ref]` / `https://github.com/owner/repo` | github | owner, repo, ref, rawBase |
| `https://<host>/<group>/<repo>[.git]`（host≠github.com） | gitlab | host, group, repo, ref |
| `https://gitlab.com/<group>/<repo>` | gitlab | host=gitlab.com |

参考 `packages/cli/src/utils/template-fetcher.ts parseRegistrySource` 的自托管 host 逻辑（不跨包 import）。

## detectCustomWorkflow 改

```
projSource = readRegistrySource(projectPath)      // .trellis/config.yaml registry.spec.source
mp = projSource ? { source: projSource, localPath?, proxy? } : globalMp
resolved = parseMarketplaceSource(mp.source)       // provider github|gitlab + host?
upstream = resolveUpstreamFile(mp, id, file, proxy) // provider 分流
```
CustomWorkflowStatus 加 `sourceProvider` / `sourceHost`（前端展示「gitlab · gitlab-cloud.hisense.com」）。

## 代理（仅 github + npm）

- undici `ProxyAgent`（Node 内置）：`fetch(url, { dispatcher: proxy ? new ProxyAgent(proxy) : undefined })`。
- `config.marketplace.proxy`（github raw + npm 用，如 7890）；gitlab 走 glab 不走此 proxy。
- `fetchLatestNpmVersion`（A1）接受 proxy。

## readRegistrySource（新 `scanner/registry-source.ts`）

行扫描 `.trellis/config.yaml`：找 `registry:` → 缩进 `spec:` → 缩进 `source: <url>`，返回 url 或 null（复用 project-scanner 轻量 YAML 风格，不引 YAML 库）。

## Contracts

```ts
MarketplaceConfigSchema = z.object({
  source: z.string().default('gh:mindfold-ai/marketplace'),
  localPath: z.string().optional(),
  proxy: z.string().optional(),           // github raw + npm
});

CustomWorkflowStatus {
  ...
  sourceProvider?: 'github' | 'gitlab';
  sourceHost?: string;
}
```

## 新增/改动文件

```
server/src/scanner/registry-source.ts        // 新：readRegistrySource
server/src/scanner/marketplace-source.ts     // 改：parseMarketplaceSource(gitlab host) + provider 分流 + glabApiRaw + proxy
server/src/scanner/workflow-version.ts       // 改：detectCustomWorkflow 用项目源 + sourceProvider/Host；fetchLatestNpmVersion(proxy)
server/src/schemas/types.ts                  // 改：marketplace.proxy + CustomWorkflowStatus.sourceProvider/Host
server/test/{registry-source,marketplace-source,workflow-version}.test.ts
web/src/components/WorkflowVersionPanel.tsx  // 改：显示源
web/src/routes/settings.tsx                  // 改：marketplace 加 proxy 输入
```

## Tradeoffs

- **glab subprocess**：每次 spawn 有开销（~50-100ms）；TTL 缓存（已有 WorkflowVersionCache）缓解。比存 token 干净（复用本机认证）。
- **per-project source**（从 config 读）vs 全局映射：前者更准、零配置；无 registry 段则回退全局。
- **glab 依赖**：要求本机装 glab 且登录对应 host；未装 → gitlab 源降级 unknown（不崩），github 不受影响。

## Compatibility & Rollout

- 纯扩展。`marketplace:{source,localPath}`（无 proxy）继续工作。A2 优先项目 registry source；旧全局作 fallback。
- 回滚：移除 proxy + provider 分流（回 raw-only）。
