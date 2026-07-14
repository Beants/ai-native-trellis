# Script-First 多 Agent 工作流：确定性门禁 + Multica 原生编排

> 状态：Draft（v2，按 script-first 方法论 + Multica 实测重写）
> 日期：2026-07-14
> 作者：马旭

---

## 0. 本文档的论点与上版的差别

上版以"DAG-Driven"为题、要自建一套 Parser/binder + draw.io + gate-result.jsonl 引擎。核对 Multica 源码与 `script-first-architecture` / `methodology-ownership` 两篇方法论后，确认：

- **论点不变**：编排靠 engine 不靠 prompt；门禁不可绕过；上下文靠文件交接；自动接力 + 人介入两点。
- **机制几乎全换**：Multica 原生已有 squad + staged parent-issue + child-done 自动 wake + `local_directory` 共享目录，自造引擎是重复造轮子。
- **重心校正**：真正的重心是 **script-first（脚本管确定性，prompt 只留语义判断）**，不是 DAG。DAG/stage 只是承载门禁的骨架。

---

## 1. 问题

当前 AI coding agent 的协作模式有两个结构性缺口：

**缺口一：编排靠 prompt，不靠 engine。**
Trellis 的 `workflow.md` 用 breadcrumb 提示 AI"现在该干什么"——建议性的，AI 可跳过。没有"多 agent 按确定性门禁硬推进"的能力。

**缺口二：上下文在角色交接中丢失。**
评审时真正担心的风险、分发时的判断依据、执行时的边界条件、验收不通过的真实原因——在角色间转述时丢失。Agent 要连续完成一件事，最需要这些上下文。

---

## 2. 设计目标

| 目标 | 衡量标准 |
|---|---|
| 编排不依赖 prompt | agent 不知道流程全貌；门禁由确定性代码判定，不靠 AI 自觉 |
| 门禁分层、诚实 | 脚本能判的用脚本（硬）；纯语义判断不假装硬，记证据 + 熔断兜底 |
| 上下文零丢失 | agent 间通过文件交接，不靠 session 或转述 |
| 人类在关键点可介入 | Spec 澄清 + 验收两个人类门禁，其余自动 |
| 架构解耦 | 每层可独立升级，sync 主分支不炸 |
| 复用已有资产 | `marketplace/` 下 11 个脚本 + 11 篇 guide 不重写（安装后复用） |
| 不绑具名 agent | 节点是角色槽，按能力检测选 agent，可 fallback |

---

## 3. 架构总览

**一个需求 = 一个 parent issue**，下面挂一组 **staged child issue**。Multica 原生的 stage 屏障负责硬推进，门禁挂在 stage 之间。

```
parent issue（一个需求，指派给 leader）
 │
 ├─ stage 1  执行者 agent   ← 干活，产 artifact（local_directory 共享目录）
 ├─ stage 2  门禁           ← 脚本(确定性) 或 gate-runner+skill(语义)
 ├─ stage 3  人             ← Spec Freeze / 验收（human gate）
 ├─ stage 4  执行者 agent
 ├─ stage 5  门禁
 └─ ...

引擎 = Multica 原生：
  parent/child issue + issue create --stage + 屏障闭合→wake leader→提下一 stage
共享状态 = local_directory（同 project 的 worker 跑同一目录，锁串行）
证据     = issue 评论 + 结构化 yaml artifact
人介入   = CLI 原生 --session <id> resume（已存在，无需 Multica 改动）
```

**不自造 Parser/binder、不建 draw.io 编辑器、不造 gate-result.jsonl 独立证据系统。** 编排交给 Multica 原生，我们只定义 stage 结构 + 门禁。

---

## 4. 核心组件

### 4.1 流水线定义层

**v0 用声明式定义（YAML 或直接 issue + `--stage`），不做 draw.io。** 单 DAG 场景，draw.io+XML+parser 是过早抽象（违反 Simplicity First）。等真有"多种 DAG 要画"时再上可视化。

**节点是角色槽，不是具名 agent：**

```yaml
stages:
  - id: plan
    role: planner            # 角色契约，按能力检测选 agent
    produces: [prd.md, design.md, plan-state.yaml]
  - id: plan_gate
    kind: script             # 确定性门禁
    run: plan_contract_check.py
  - id: spec_freeze
    kind: human              # 人即门禁
  - id: implement
    role: implementer
    produces: [code, baseline/after.json]
  - id: baseline_gate
    kind: script
    run: baseline.py diff
  - id: review
    role: reviewer           # 纯语义 → soft gate，见 4.4 / 7
    produces: [review-verdict.yaml]
  - id: delivery_gate
    kind: script
    run: delivery_checklist.py
  - id: acceptance
    kind: human
```

`role` 不绑死 agent 或 CLI。运行时按能力检测选可用 agent（claude/codex/opencode…），缺失则走同角色契约的 fallback——`methodology-ownership` 铁律：具名第三方 agent 绝不是可移植硬依赖。

### 4.2 上下文交接：共享目录，不是 repo 分支

**同一个 project 的所有 worker agent 跑在同一个 `local_directory`**，由 `LocalPathLocker` 串行。跨 agent 上下文走文件，不走 git 分支，也不走 session。

```
planner 写 prd.md      → local_directory/
implementer 读 prd.md  → 同一目录，写代码 + baseline/after.json
reviewer 读 diff       → 同一目录，写 review-verdict.yaml
```

挂载方式（已核实 CLI）：

```bash
multica project resource add <proj> --type local_directory \
  --local-path /abs/path --daemon-id <daemon>
```

为什么不用上版的 `plan/<slug>` 分支交接：`PriorWorkDir`（`types.go`）已实现同 issue 跨 task 复用 workdir，GC 永不进 `.git`，TTL 默认 24h。本地目录就是共享点，分支是多余的。

**文件归属**（来自 `plan-artifact-contract`）：

| 文件 | Producer | Consumer |
|---|---|---|
| `prd.md` / `design.md` | planner | implementer |
| `plan-state.yaml` | planner | 门禁 |
| `review-verdict.yaml` | reviewer | 下一门禁 / 人 |
| `baseline/{before,after,diff}.json` | implementer + 脚本 | reviewer |
| `implementation-result.yaml` | implementer | 交付门禁 |

### 4.3 编排引擎 = Multica 原生 stage 屏障

**不是自造 Parser。** 推进规则全是 Multica server 端确定性代码：

- child issue 带 `--stage <N>`，同 stage 所有 sibling 终态（`done`/`cancelled`）→ 屏障闭合。
- 屏障闭合 → server 自动在 parent 发 system comment + **wake leader**。
- leader 把下一 stage 的 child 从 `backlog` 提到 `todo`（`todo` 即触发 agent）。
- 固定流水线里 leader 的活接近确定性（提下一个 stage）。

```bash
multica issue create --parent <parent> --stage 1 --assignee <planner-agent> --status todo
multica issue create --parent <parent> --stage 2 --assignee <gate-runner>  --status backlog
# stage1 全终态 → wake leader → leader 把 stage2 提到 todo → gate-runner 触发
```

**自动接力（"凌晨三点"）就是这套**：`notifyParentOfChildDone` + `dispatchParentAssigneeTrigger` 已确定性实现，不是要新建的东西。

### 4.4 门禁：script-first 四步判定 + 三层硬度

这是本设计的**真正重心**（不是 DAG）。拿到一个门禁需求，按 `script-first-architecture` 的四步判定：

```
1. 结果能用 exit code (0/1/2) 表达？ → 能：继续 2
2. 输入是结构化的（文件/字段/状态存在性）？ → 是：Script·Gate
3. 能脚本备料、模型再判？ → 能：混合
4. 纯语义判断 → Prompt + Skill（soft）
```

由此分**三层硬度**，这是上版最大的遗漏：

| 层 | 例子 | 强制力 | 落地 |
|---|---|---|---|
| **Script（硬）** | `plan_contract_check`、`baseline diff`、`delivery_checklist`、lint/test exit code | 屏障硬阻断 | gate-runner 跑脚本，exit 0→done 推进，≠0→留开回退 |
| **Hybrid（半硬）** | PRD 完整性、范围溢出 | 脚本备料+模型判 | 脚本提取，模型判定，结论进证据 |
| **Pure-model（软）** | 代码审查质量、PRD 清晰度 | **不硬阻断** | 记 verdict + findings 为证据；在下一个 human gate 暴露 / leader rework / 熔断兜底 |

**gate-runner** = 一个薄 agent，干两件事：跑脚本门禁（翻译 exit code→issue 状态）；承载语义 skill（hybrid/soft）。**纯模型门禁绝不挂屏障当硬 gate**——否则就是给软判断套硬壳，静默假性通过。

### 4.5 调度：pull 模型，Multica 零改动

**Multica 是 pull，不是 push。** 没有 `POST /agents/{id}/tasks` 派活端点。实际：

- daemon 每 3s 轮询 `POST /runtimes/{id}/tasks/claim` 认领。
- "派活" = `multica issue create --assignee <agent|squad>` 或 `issue assign`。
- 观测完成 = 轮询 `GET /tasks/{id}/status` + `/messages`。

leader 建 staged child issue 即派活。**Multica 一行不用改。**

### 4.6 人介入：两种路径，按交互频率选

人介入不是常态，是安全阀。按交互频率分两种路径：

**路径一：终端交互（Spec 澄清——多轮高频）**

Spec 澄清是人最频繁介入的点。planner 出 prd + test cases → 人逐条看 → 说"这个不对" → planner 改 → 人再看 → "还是不对" → planner 再改……这个循环可能 5-10 轮。

issue 评论做这个体验很差：每条评论触发一次 headless spawn（daemon 3s 轮询 + agent 冷启动 + 完整上下文加载），一轮等 1-2 分钟。

终端交互是实时的：

```
1. planner headless 跑完 → SessionID 记在 task 上
2. 人从 task 详情读 SessionID
3. 终端续聊（实时多轮）：
   $ claude --session <id>
   > TC-004 改成截断不要分页
   < planner 改 prd + test cases，立即返回
   > 验收标准第 3 条也要改
   < planner 再改，立即返回
   > OK，冻结
4. 退出终端 → 在 issue 里 mark done → Spec Freeze
```

**路径二：issue 评论（熔断 / 验收——单轮低频）**

不需要多轮交互的场景，用 issue 评论触发 Multica 自动 resume：

```
1. 人在 issue 里加评论（如熔断后给线索、或补充要求）
2. 评论触发新 task → daemon claim
   → GetLastTaskSession(agent_id, issue_id) 自动查到 SessionID
   → workdir 匹配（local_directory 共享）
   → daemon 自动 --resume + 评论内容作为 prompt
3. agent 续修 → done
```

**两种路径都不需要 Multica 加任何东西。** session resume 是 Multica 原生的：

- `handler/daemon.go` ClaimTask 时自动查 `GetLastTaskSession(agent_id, issue_id, runtime_id)`
- `daemon/daemon.go` 构建 `ExecOptions{ResumeSessionID: task.PriorSessionID}`
- 各 backend 自动加 `--resume`（Claude）/ `thread/resume`（Codex）/ `session/resume`（ACP）
- workdir 守卫 `gateResumeToReusedWorkdir`：`local_directory` 共享目录天然匹配 → session 不被丢弃

human gate 就是 `--assignee <member>` 的 child issue：人 mark `done` = 通过。

### 4.7 外部系统：MCP + skill，不进 engine

GitLab MR / Jira / 企业微信 / 测试平台，通过 MCP server + skill 接入，挂在执行者 agent 上。门禁只管 exit code / verdict，外部动作由 agent 的 skill 负责。

---

## 5. Session 续接：Multica 内部机制，不是跨层契约

SessionID 是 Multica daemon 内部的续接指针，**leader / gate-runner / 人都不需要手动传递它**。

**自动续接机制**（已核实源码）：

| 环节 | 机制 | 源码位置 |
|---|---|---|
| 记录 | task 完成时 `CompleteTask` 事务写 `session_id` | `service/task.go:1832` |
| 查找 | daemon claim 时 `GetLastTaskSession(agent_id, issue_id)` | `handler/daemon.go:1825` |
| 匹配 | `prior.RuntimeID == task.RuntimeID` 才续接 | `handler/daemon.go:1893` |
| 丢弃 | workdir 不匹配时清空（`gateResumeToReusedWorkdir`） | `daemon/daemon.go:3264` |
| 注入 | `ExecOptions{ResumeSessionID: task.PriorSessionID}` | `daemon/daemon.go:3906` |

**关键约束**：

- 续接是 by `(agent_id, issue_id, runtime_id)`——**同一个 child issue 重触发即自动续接**。
- `local_directory` 共享目录天然 workdir 一致 → session 不被丢弃。
- leader 不碰 SessionID。gate-runner 不碰 SessionID。parser 不存在。

**跨 agent 上下文不走 session，走文件**（4.2）。SessionID 只管同一 agent 在同一 issue 上的对话续接（含回退续修）。

---

## 6. 状态机

### 6.1 stage / child issue 状态（原生）

合法值：`backlog / todo / in_progress / in_review / done / blocked / cancelled`。

- `backlog` = 未提上日程（下一 stage 等屏障）。
- `todo` = 提上日程，触发 agent。
- `done`/`cancelled` = 终态，参与屏障闭合。

### 6.2 失败与回退

门禁 fail → child 留开（不 done）+ 评论附 findings → leader 被 wake → leader 把**原来的 stage 4 child issue** 重新提回 `todo`（而不是建新 child）→ daemon claim 同一 issue → `GetLastTaskSession(agent, issue)` 自动查到 SessionID → 自动 `--resume` 续修。

回退不是第二套机制，就是"leader 这次提的是上游 stage 的原有 child，而不是下一 stage"。因为复用同一 child issue，SessionID 自动续接，leader 不碰 session。

### 6.3 熔断

同一 edge 反复 fail（≥3）→ reassign 给人。这是**人介入的第三个入口（计划外）**，区别于 Spec Freeze / 验收两个计划内入口。诚实承认：系统不是永远全自动，熔断叫人是边界。

### 6.4 不需要 `paused_by_human`

上版提的 `paused_by_human` task 状态是多余的。headless 跑完即终态，"暂停"= leader 暂不提下一 stage，是编排侧等待，不需要 Multica 加状态。

---

## 7. 门禁强制执行（methodology 核心）

### 7.1 与 breadcrumb 的区别

| | Trellis breadcrumb | stage 门禁 |
|---|---|---|
| 载体 | prompt 里的 HARD BLOCK 文本 | stage 屏障 + 脚本 exit code |
| 谁判断 | AI 读 breadcrumb 自觉 | server 硬拦截（门禁没终态，下一 stage 提不上 `todo`） |
| 能否绕过 | 能 | 脚本门禁不能；纯模型门禁本就不该硬阻断 |

### 7.2 evidence ≠ lifecycle（`methodology-ownership` 铁律）

- `gate-result` / `review-verdict.yaml` / worker 的 `DONE`/`BLOCKED` 是**交接证据**，不是生命周期状态。
- Trellis `task.json` / Multica issue status 才是**生命周期账本**。
- 搬到 Multica 屏障后要注意：屏障用 issue status 触发，但**门禁的判定依据（脚本 exit / verdict）必须是证据，不能直接当状态**。gate-runner 的职责正是把证据翻译成一次状态翻转，二者不混。

### 7.3 不要把 prompt 能做的事塞进 prompt

每要往流程里加"应该做 X"：X 能用 exit code 表达？能 → 写脚本，prompt 里只写"跑这个命令"。反例：在 agent 指令里写"检查 prd.md 有没有 acceptance 段"——这是 `plan_contract_check.py` 该干的。

---

## 8. 解耦保证

| 层 | 更新方式 | 影响范围 |
|---|---|---|
| stage 定义（YAML/issue） | 改声明 | 只影响流程结构 |
| 门禁脚本 | 独立文件，挂在 stage | 只影响判定逻辑 |
| Multica | sync 主分支 | 只影响调度（且本设计零改动） |
| agent / CLI | 独立升级 | 只影响执行 |

主分支 sync 不炸：流程定义是 issue/stage 数据，不在 Multica 代码里；门禁脚本挂在 project 资源里；workdir 每任务隔离。

---

## 9. 与现有资产的关系

```
已有资产（marketplace/ 子模块，安装后复用）          在新架构中的位置
─────────────────────────────────────────────────────────────────
script-first-architecture.md            →  本设计的方法论根（四步判定 + 三层硬度）
methodology-ownership.md                →  evidence≠lifecycle、不绑具名 agent 等铁律
11 个 Python 脚本                        →  直接当 script 门禁（plan_contract/baseline/delivery_check…）
11 篇 spec guide                         →  注入 agent context
release-plan skill                      →  planner 角色的 skill
review/verify 指令                       →  reviewer 角色（soft gate）
plan-artifact-contract                  →  4.2 文件归属表
evidence-and-quality-gates              →  7 门禁分层
─────────────────────────────────────────────────────────────────
上版要造、本版砍掉的：
  Parser/binder 引擎        →  Multica 原生 stage 屏障替代
  draw.io DAG 编辑器        →  v0 声明式（YAML/issue）
  gate-result.jsonl 独立系统 →  issue 评论 + yaml artifact 替代
  plan/<slug> 分支交接       →  local_directory 共享目录替代
  workflow.md breadcrumb    →  stage 屏障硬调度替代
```

**不重写任何已有资产。** 上版的 Parser/draw.io/jsonl/分支是升级被替代的关系。

---

## 10. Non-Goals

- **不做可视化 workflow builder。** v0 声明式够用，draw.io 等"多 DAG 要画"时再说。
- **不自造 Parser/binder。** 用 Multica 原生 stage。
- **不把纯模型判断当硬 gate。** 代码审查等走 soft gate + 熔断，不挂屏障。
- **不绑具名 agent / 指定 CLI。** 角色槽 + 能力检测 + fallback。
- **不改 Multica。** pull 模型 + 原生 session resume，零改动。（长路：给 stage 屏障加 server 端 `gate_script`，对齐上游 #1943，需 PR。）
- **不做多项目聚合 / 能力匹配调度。** v0 单项目、角色写死。

---

## 11. 已验证（源码确认）

读 Multica 源码（`/Users/xu/Documents/Projects/multica`）后，**全部待验证项已确认**：

| 问题 | 状态 | 源码依据 |
|---|---|---|
| pull 还是 push 派活 | ✅ pull | `/runtimes/{id}/tasks/claim`（`handler/daemon.go`） |
| SessionID streaming 暴露 | ✅ 已存在 | `Message.SessionID`（`agent.go:111`） |
| 同 issue 跨 task 复用 workdir | ✅ `PriorWorkDir` | `daemon.go:3561`、`handler/agent.go:299` |
| `--stage` 能否 CLI 设 | ✅ 已存在 | `issue create --stage <N>` |
| `local_directory` 挂载 | ✅ 已存在 | `project resource add --type local_directory` |
| **stage 屏障硬阻断** | ✅ 确认 | `stageBarrierClosed`（`issue_child_done.go:370`）：gate child 没 done → 屏障不闭合 → `notifyParentOfChildDone` 直接 return → leader 不被 wake → 下一 stage 不触发 |
| **--resume 两段式** | ✅ 确认 | `gateResumeToReusedWorkdir`（`daemon.go:3262`）：`local_directory` workdir 一致 → `PriorSessionID` 不被丢弃 → `ExecOptions.ResumeSessionID` 自动注入 → Claude `--resume` |
| **local_directory 跨 worker 共享** | ✅ 确认 | `LocalPathLocker`（`local_directory.go:354`）：同 `realPath` 串行；leader task 不绑目录（`localDirectoryAssignmentForTask:44`） |

**无剩余 spike。可以开干。**

---

## 12. 参考

**方法论（本仓 `marketplace/specs/ai-native-harness-dev/guides/`）**
- `script-first-architecture.md` — 脚本管确定性，prompt 只留语义判断（四步判定 + 三层硬度）
- `methodology-ownership.md` — 归属矩阵、evidence≠lifecycle、不绑具名 agent
- `evidence-and-quality-gates.md`、`plan-artifact-contract.md`

**Multica**
- 源码：`server/internal/handler/{squad_briefing,issue_child_done}.go`、`server/internal/daemon/local_directory.go`、`server/pkg/agent/agent.go`
- `CLI_AND_DAEMON.md`、`docs/custom-runtimes.md`、`SELF_HOSTING.md`
- Issue #1943（workflow orchestration 需求，社区已否掉 coordinator-skill 与轮询）：`github.com/multica-ai/multica/issues/1943`
- PR #1281（external session resume，Open，仅 Codex）：`github.com/multica-ai/multica/pull/1281`

**实践参考**
- 腾讯 TEG《从 AI Coding 到 Harness Engineering》《凌晨3点的 AI 军团》
- 30 次批量实验报告：`marketplace/docs/experiments/bulk-experiment-report.md`

---

## 附录 A：用户故事

> 以下五个故事从简到复杂，每个展示架构的不同层。所有时间线假设 agent 在 headless 模式下运行，人在不在线不阻塞自动接力。

### A.1 标准功能开发 — "给 Dashboard 加导出 CSV"

**场景**：海信商城，产品提了个需求——Dashboard 支持导出 CSV。

**Day 1 下午 17:00 — 发起**

马旭在 Multica 创建 parent issue：

```
标题：Dashboard 导出 CSV
描述：用户在 Evidence Panel 点导出，下载当前 task 的 gate-result.jsonl 转成 CSV
```

Assignee = leader agent（squad）。马旭下班了。

**17:02 — Stage 1: Plan（自动）**

屏障闭合，wake leader。Leader 建 stage 1 child issue，assign 给 planner。

planner 在 `local_directory` 里：

```
读 knowledge base → 发现 dashboard 前端在 apps/web/
分析影响半径 → 前端 1 个组件 + 后端 1 个 API endpoint
写 prd.md：用户故事、验收标准、约束
写 design.md：后端加 /api/tasks/{id}/export?format=csv，前端加导出按钮
写 implement.md：3 个 Task（后端 / 前端 / E2E 验证）
写 business-test-cases.md：
  TC-001：导出文件名含 task ID + 日期
  TC-002：CSV 含所有 gate 事件
  TC-003：空 task 导出只含表头
  TC-004：超过 10MB 时分页导出
```

mark done。17:08。

**17:08 — Stage 2: Plan Gate（脚本门禁）**

gate-runner 跑 `plan_contract_check.py`：

```
prd.md ✅ / 验收标准 ✅ / design.md ✅ / implement.md ✅ / source-index.md ✅
exit 0
```

mark done。17:08。

**17:09 — Stage 3: Spec Freeze（★ 人类）**

Leader 建 child，assignee = 马旭。马旭不在线，issue 停在 `todo`。

**Day 2 上午 09:30 — 人介入（Spec 澄清，终端多轮）**

马旭读 prd.md + business-test-cases.md，发现 TC-004 写的是"分页导出"但他的真实需求是"截断 + 提示"。

Spec 澄清是高频多轮对话，从 task 详情读 planner 的 SessionID，终端续聊：

```
$ claude --session <planner-session-id>
> TC-004 改成截断 + 提示总条数，不要分页
< planner 改 prd + test cases，立即返回
> 验收标准第 3 条"文件 ≤10MB"也改成"单次导出 ≤10MB，超出截断"
< planner 再改，立即返回
> OK
```

planner 续修完。马旭退出终端，在 stage 3 child issue mark `done`。**Spec Freeze。**

**09:35 — Stage 4: Implement（凌晨三点）**

Leader wake，建 stage 4 child，assign 给 implementer。

implementer 读 prd.md + design.md + implement.md：

```
后端：加 export handler，读 gate-result.jsonl → CSV
前端：加导出按钮 + loading 态
单测：6 个（覆盖 TC-001~TC-004 + 边界）
技术侧 test cases 补充：
  TC-005：API content-type 正确
  TC-006：截断时返回提示信息
跑 baseline.py snapshot --phase after
编译 pass → commit → 写 implementation-result.yaml
```

mark done。09:52。

**09:52 — Stage 5: Baseline Gate（脚本）**

```
baseline.py diff → new_failures=0, blocking=False
exit 0
```

**09:52 — Stage 6: Review（soft gate）**

reviewer 读 diff + prd.md，产出 `review-verdict.yaml`：

```yaml
verdict: CONDITIONAL
findings:
  - severity: minor
    issue: 错误信息用了英文，项目规范是中文
  - severity: info
    issue: loading 态缺 spinner
no_blockers: true
```

soft gate，不阻断，推进继续。

**09:53 — Stage 7: Adversarial Gate（hybrid）**

gate-runner 跑对抗性 skill（脚本备料 + 新鲜上下文模型判定）：

```
正确性：CSV 转义处理（含逗号、换行字段）✅
安全性：路径穿越检查 ✅
集成：endpoint 已注册路由 ✅
verdict: PASS
```

**09:54 — Stage 8: Delivery Gate（脚本）**

```
delivery_checklist.py → 所有制品齐全 → READY
exit 0
```

**09:54 — Stage 9: Acceptance（★ 人类）**

马旭跑了一遍 API，TC-001~006 全过。minor findings 记了但接受。mark done。

parent issue 自动关闭。

**小结**：人介入 2 次（5 分钟 + 5 分钟），其余全自动，总 wall-clock 约 17 小时（含过夜等待）。

---

### A.2 Bug Fix 短闭环 — "导出 CSV 乱码"

**场景**：上面导出的 CSV 在 Excel 里乱码。bugfix profile，Spec Freeze 条件跳过。

**14:00 — 发起**

```
标题：Bug — CSV 导出 Excel 乱码
type: bugfix
```

**14:01 — Plan（自动）**

planner 确认根因（Go encoding/csv 默认无 BOM），写精简 prd + 3 个 test case。mark done。

**14:02 — Plan Gate（脚本）**

pass。

**14:02 — Spec Freeze（跳过）**

bugfix profile，条件跳过。

**14:03 — Implement（自动）**

implementer 加一行 BOM 头写入 + 1 个单测验证前 3 字节。mark done。

**14:06 — Baseline Gate**

new_failures=0。pass。

**14:06 — Review**

```yaml
verdict: APPROVED
findings: []
```

**14:06 — Adversarial Gate**

BOM 字节正确，不影响其他格式。PASS。

**14:07 — Delivery Gate**

READY。

**14:07 — Acceptance**

马旭下载 CSV，Excel 正常。mark done。

**小结**：7 分钟，零人介入。

---

### A.3 门禁失败 + 回退 — "单测没过"

**场景**：implementer 写完代码，TC-004 单测挂了。

**Implement 阶段**

implementer 跑单测，TC-004 失败（截断逻辑没正确实现）。报告：

```yaml
status: DONE_WITH_CONCERNS
concerns:
  - TC-004 截断逻辑 bug，已尝试修复未成功
```

mark done（带 concerns）。

**Baseline Gate**

```
baseline.py diff → new_failures=1, blocking=True
exit 1
```

gate-runner **不 mark done，留开**，写评论：

```
@implementer: baseline diff blocking — TC-004 new failure
详情见 baseline/diff.json
```

**回退**

Leader 被 wake，看到 gate child 没 done → 不建新 child，而是把**原来的 stage 4 child issue** 重新提回 `todo`，评论附上 findings：

```
@implementer: baseline diff blocking — TC-004 new failure
详情见 baseline/diff.json
```

daemon claim 同一 issue → `GetLastTaskSession(implementer, stage4_issue)` 自动查到 SessionID → workdir 匹配（local_directory 共享）→ 自动 `--resume` → implementer 带着之前的对话上下文 + 评论里的 findings 续修。

implementer 拿到的是**聚焦的 findings**（评论内容），不是完整上游 context。修好，重跑 baseline diff → new_failures=0。mark done。

**小结**：回退不是第二套机制——leader 复用同一 child issue 重触发，Multica 自动 resume。implementer 续修就是 fixer。

---

### A.4 熔断 — "同一门禁反复失败 3 次"

**场景**：TC-004 连续 3 次 baseline_gate 失败。

**第 3 次失败**

`rollback_counter.py` 追踪到同一 edge 第 3 次 fail → 熔断。

gate-runner **不**建回退 child，在 parent issue 写评论：

```
⚠️ 熔断：implement → baseline_gate 连续失败 3 次
最后失败：TC-004 截断逻辑
前两次：LIMIT 修复、OFFSET 修复，均未解决
建议：可能是设计层面问题，需要人介入
```

Leader 被 wake，看到熔断标记，不提下一 stage，把 parent assignee 改回马旭。

马旭在 stage 4 child issue 里加评论，描述 SQL 方言问题（SQLite 和 MySQL LIMIT 语法不同）。评论触发 daemon claim → 自动 resume implementer session → implementer 带着新线索续修。

修完通知 leader 继续。

**小结**：熔断 = 第三个人类入口（计划外）。系统诚实承认边界——不是所有事都能自动。

---

### A.5 多任务并行 — "一个需求拆 3 个接口"

**场景**：给 Dashboard 加 3 个独立导出功能：CSV、PDF、Excel。

**Plan 阶段**

planner 判断要拆，写 `task-map.md`：

```
Task A：CSV 导出（独立）
Task B：PDF 导出（独立）
Task C：Excel 导出（独立）
依赖分析：互相独立，可并行
```

**Spec Freeze**

人评审 prd + task-map，确认拆法。

**Implement（Fan-out 并行）**

Leader 建 3 个并行 child issue（同一 stage），三个 implementer 在各自 workdir 并发跑。

**Stage 屏障收敛（AND）**

三个 child 都 done → 屏障闭合 → wake leader → 建集成收口 child：

```
assign implementer："合并三个导出功能到主路由，跑全量编译"
```

集成 pass → 进入 baseline_gate → 后续流程同 A.1。

**小结**：Fan-out 不是自造的，是 Multica 原生 stage 屏障 + 并发任务槽。

---

### A.6 五个故事覆盖的架构能力

| 故事 | 展示的能力 |
|---|---|
| A.1 标准功能开发 | 完整流水线 + 两个人类参与点 + 终端介入 Spec 澄清 |
| A.2 Bug Fix | bugfix profile 条件跳过 spec_freeze + 快速闭环 |
| A.3 门禁失败回退 | baseline gate 硬阻断 + 同一 child issue 重触发 = 自动 resume = fixer |
| A.4 熔断 | 第三个人类入口（计划外）+ issue 评论给线索 |
| A.5 多任务并行 | stage 屏障 Fan-out + 并发任务槽 + AND 收敛 |

**没出现的（本设计明确不做的）**：

| 不做的 | 理由 |
|---|---|
| 自造 Parser | Multica stage 屏障原生 |
| draw.io DAG 编辑器 | YAML 声明式够用 |
| plan/<slug> 分支交接 | local_directory 共享目录替代 |
| 11+ 个独立 agent | 3 角色 + gate-runner，skill 不是角色 |
| paused_by_human 状态 | headless 跑完即终态，编排侧等待 |
| 纯模型判断当硬 gate | 走 soft gate + 熔断，不挂屏障 |

---

## 附录 B：Desktop Fork 思路 — 快速唤起终端续聊

### 问题

Spec 澄清是多轮高频对话，需要人在终端实时交互。当前流程是：人从 task 详情读 SessionID → 手动开终端 → 手动 cd workdir → 手动拼命令（`claude --resume <id>`）→ 才能开始对话。

这个手动步骤每轮 Spec Freeze 都要走一遍，是体验瓶颈。

### 思路

Fork Multica desktop，加一个"一键唤起终端续聊"按钮。不碰 server、不碰 daemon、不碰 stage 屏障——只改 desktop 前端。

**数据已有**：task 详情 API 已返回 `prior_session_id` + `work_dir`。不需要 server 加任何字段。

**改动三块**：

1. **Main 进程 IPC handler** — 接收 renderer 的请求，按 provider 类型拼 resume 命令，调用系统终端打开。各 CLI 的 resume 参数格式不同（`--resume` / `thread/resume` / `--session`），需要一张 provider → 参数映射表，从 `server/pkg/agent/*.go` 的 buildArgs 抄。

2. **Task 详情页按钮** — 当 task 有 `prior_session_id` 时，显示"Resume Session"按钮。点击调 IPC handler。Web 环境下（非 desktop）降级为复制命令到剪贴板。

3. **Provider 参数映射表** — 静态映射：provider → CLI resume 参数格式。维护成本低——新 CLI 接入时加一行。

### 不碰的

- server / daemon / stage 屏障 / CLI 本身——全不动
- session resume 机制——Multica 原生已有
- `local_directory` 共享——不受影响

### 改动量

~3-4 个文件，~90 行代码。纯前端改动，不影响 sync 主分支的稳定性（fork 分支独立维护）。
