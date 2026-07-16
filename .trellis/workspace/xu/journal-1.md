# Journal - xu (Part 1)

> AI development session journal
> Started: 2026-07-11

---



## Session 1: Marketplace public distribution: neutralize, publish, verify

**Date**: 2026-07-13
**Task**: Marketplace public distribution: neutralize, publish, verify
**Package**: cli
**Branch**: `feat/ai-native-distribution`

### Summary

Took the marketplace from internal-GitLab-only to a live public repo at https://github.com/Beants/trellis-marketplace. Created child task 07-13 under 07-11 with full prd/design/implement. Decisions: clean single-commit history (squash), Git-only anonymous clone (no npm publish), in-place neutralization with --source flag so one tree serves public+internal. Neutralized all internal hostnames/brand strings/local paths (check-public-ready.mjs: 39->0 findings), added MIT LICENSE + CONTRIBUTING, parameterized installer DEFAULT_SOURCE, built publish-public.mjs (export->invariants->secrets->squash, no auto-push). Verified: independent trellis-check PASS (12 items), targeted secrets scan clean, anonymous clone test passes, single commit 313c104 no internal history. Fixed 4 bugs during publish: macOS /tmp->/private/tmp symlink broke ESM entry-guard + self-exclusion (realpathSync fix), --allow-empty=false syntax, gitleaks arm64 binary SIGKILL (graceful scanner degradation). Captured the macOS symlink+ESM gotcha into cli/backend/quality-guidelines.md. Note: full gitleaks scan deferred to Linux CI (binary broken on Apple Silicon); marketplace submodule pointer in parent is stale (9812b7b) pending user's 07-11 commit.

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `cd45d377` | (see git log) |
| `fa06ec6f` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 2: Dashboard: workflow 版本漂移检测 + 跨项目知识检索

**Date**: 2026-07-16
**Task**: Dashboard: workflow 版本漂移检测 + 跨项目知识检索
**Package**: cli
**Branch**: `feat/ai-native-distribution`

### Summary

为 trellis-dashboard 新增两功能。(A) workflow 版本漂移检测：A1 核心运行时（.template-hashes.json 基线 hash + npm 版本对比）、A2 定制 workflow（识别 native/bundle-dir/content-match/unknown + marketplace 上游内容 hash 对比，本地优先/远程回退，allSettled 独立降级），合并到一个 WorkflowVersionStatus + TTL 缓存。(B) 跨项目知识检索：search 扩展到 task+spec+journal，source 过滤+分组。Research 推翻'对比 marketplace'初判、定案两层方案。trellis-check 验收全绿、自修 1 个 Promise.all 独立降级违规。server 160 + web 71 测试、新模块 coverage ≥88%、typecheck/lint 干净。dashboard 首次入库主 repo（0dc4aa11）。遗留：seed-project 是 pre-existing embedded-repo fixture 未入库；多源（github+gitlab）+ 代理支持开新 task。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `0dc4aa11` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 3: Dashboard: marketplace 多源（github+gitlab）+ 代理

**Date**: 2026-07-16
**Task**: Dashboard: marketplace 多源（github+gitlab）+ 代理
**Package**: cli
**Branch**: `feat/ai-native-distribution`

### Summary

扩展 dashboard workflow 检测上游源：per-project（从项目 .trellis/config.yaml registry.spec.source 读源，读不到回退全局）；gitlab 走 glab api（复用本机 glab 认证读私有仓库、不存 token），github 走 raw fetch + 可配代理（undici ProxyAgent，npm 也走代理）。新增 registry-source.ts（YAML 行扫描）+ parseMarketplaceSource 支持自托管 gitlab host + fetchUpstreamText provider 分流 + glabApiRaw（execFile glab api）。CustomWorkflowStatus 加 sourceProvider/sourceHost。trellis-check 验收全绿并自补 6 个 proxy 路径测试。server 176 + web 71 测试、新模块 coverage ≥80%。端到端验证：SCPAssistant（registry→gitlab）provider=gitlab host=gitlab-cloud.hisense.com upstreamReachable=true driftCount=18（b261125f）。遗留：seed-project pre-existing embedded fixture 仍排除入库。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `b261125f` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete
