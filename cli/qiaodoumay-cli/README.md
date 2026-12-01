# qiaodoumay-cli

桥豆麻衣画布（tuai）的 **Agent CLI**：把画布本地桥接
（`http://127.0.0.1:47328/agent/*`）封装成确定性的子命令，让大模型（Codex、Claude、Cursor、
画布内 Chat Agent 等）更容易**控制画布**、**理解用户需求**，并且始终在**画布规则内**操作
（白名单动作、信封结构、连线规则、UTF-8、破坏性操作确认）。

- 零依赖（Node ≥ 18.17，用内置 fetch / node:test）
- 稳定输出：`--json` 输出 `{ ok, command, request?, data?, error? }`
- `--dry-run` 只打印将要 POST 的信封，不发送
- 智能模式 `qiaodoumay agent/plan`：让画布模型自己读 capabilities + state 理解画布能力，
  再理解用户需求，在规则内规划并执行

## 快速开始

```bash
# 方式一：仓库内直接跑
node cli/qiaodoumay-cli/bin/qiaodoumay.mjs help

# 方式二：npm link（推荐，之后直接敲 qiaodoumay）
cd cli/qiaodoumay-cli
npm link
qiaodoumay version
```

## 连接画布（一次）

1. 打开桥豆麻衣画布桌面端，在「智能生产 → 自动运行 → 本机 API / MCP」点击「CLI」，复制连接说明（严格 4 行）。
2. 把 4 行原文作为参数执行：

```bash
qiaodoumay link "<粘贴画布复制连接说明的 4 行原文>"
qiaodoumay doctor        # 自检：health → capabilities → connect → state
```

连接信息保存在 `~/.qiaodoumay/config.json`（0600），也可用环境变量覆盖：
`QDMY_BASE_URL`、`QDMY_TOKEN`、`QDMY_LLM_BASE_URL`、`QDMY_LLM_API_KEY`、`QDMY_LLM_MODEL`、
`QDMY_AUTO_CONFIRM=1`。

## 常用命令

需要标准 MCP、实际图片读取、明确项目范围和生成完成回执时，优先使用 [Canvas MCP](../../docs/canvas-mcp.md)。这里的旧 `/agent/action` HTTP 回执只表示接收事件，不能作为成品生成完成的依据。

| 命令 | 作用 |
|---|---|
| `qiaodoumay state [--scope overview\|selection\|viewport\|lineage\|all] [--filter type=gen-image]` | 读画布安全摘要 |
| `qiaodoumay find <关键词> [--type gen-image]` | 搜节点拿真实 nodeId |
| `qiaodoumay show <nodeId> [--lineage]` | 节点详情与上下游 |
| `qiaodoumay create gen-image --name 主图 --prompt "…" --model nano-banana --ratio 16:9 --dry-run` | 建节点（可 dry-run） |
| `qiaodoumay connect <fromId> <toId> [--role style]` | 连线 |
| `qiaodoumay run <nodeId>` | 跑生成 |
| `qiaodoumay series --reference <input-image id> --prompt "图1" --prompt "图2"` | 同一参考图批量图生图 |
| `qiaodoumay capabilities [--quick] [--node gen-image]` | 能力清单 |
| `qiaodoumay schema [action]` | 查看动作信封模板 |
| `qiaodoumay verify "<目标描述>"` | 按目标核对画布结果 |

全部命令见 `qiaodoumay help` 与 [references/commands.md](references/commands.md)。

## 智能模式（对齐画布内置 Chat Agent：让画布模型理解并执行）

```bash
# 1) 配置 LLM（画布 Chat 模型，OpenAI 兼容 /chat/completions）
qiaodoumay llm-config --base-url https://ai.comfly.org --api-key <key> --model gemini-3.5-flash
# 或环境变量 QDMY_LLM_BASE_URL / QDMY_LLM_API_KEY / QDMY_LLM_MODEL

# 2) 只出计划（不修改画布，自动保存到 ~/.qiaodoumay/last-plan.json）
qiaodoumay plan "用参考图 logo 批量生成 4 张不同姿势的角色图"

# 3) 直接执行（画布模型读 capabilities/state → 意图识别 → 建计划 → 确认 → 逐步执行 → 校验修复）
qiaodoumay agent "用参考图 logo 批量生成 4 张不同姿势的角色图" --yes

# 参考上次计划执行 / 先看它打算干什么
qiaodoumay agent "…" --use-plan --yes
qiaodoumay agent "…" --dry-run --yes
qiaodoumay project          # 查看上次保存的计划
qiaodoumay prefs            # 查看/设置生成偏好
```

行为与画布侧栏 Chat Agent 对齐（移植自 `canvasChatAgent.service.ts` / `chatAgentCreativeIntent.ts`）：

- **意图识别**：批量任务、张数（用户原话优先）、风格+主体多参考、重新设计/延续/常规、资产类任务、设计方向门禁
- **创作计划**：`upsert_creative_project_plan`（goal + styleBible + tasks）→ `advance_creative_project_task` 推进状态
- **生成偏好**：`set_gen_prefs` / `get_gen_prefs`（model/ratio/resolution/batchCount/duration/platformGroup），create/update 未显式指定时自动套用
- **征询与确认**：`ask_user`（choiceType 对齐画布：generation_model/reference_source/platform_group/confirm_action/design_direction/creative_project_approval/…）；计划确认门禁 + 设计方向门禁 + 破坏性操作确认（TTY 交互，非交互加 `--yes`）
- **Skill 加载**：`load_skill` 读取仓库 `skills/`、`.cursor/skills/`、`~/.qiaodoumay/skills/` 的 SKILL.md
- **读取**：`read_state` / `find_nodes` / `list_models` / `get_workflow_hint` / `get_project_report`
- **执行与校验**：`execute_action` 本地做规则校验（白名单/可创建类型/public settings/连线规则）后，**通过 subprocess 真正调用 qiaodoumay CLI 子命令执行**（`qiaodoumay create/connect/run/series/…`），步骤日志显示真实命令，行为与手动敲命令完全一致；完成后自动执行 `verify` 核对（含数量校验 expectedMin/activeGenCount/quantityOk），未通过自动修复 1 轮（对齐 MAX_AUTO_REPAIR_ROUNDS=1）

## 输出契约

`--json` 输出：

```json
{
  "ok": true,
  "command": "create",
  "request": { "action": "create_node", "payload": { ... } },
  "data": { "ok": true, "nodeId": "..." }
}
```

写操作永远走 `{ action, payload }` 信封，业务字段在 `payload` 内，中文 UTF-8。

## 会话日志 / 长任务目标 / 工具流水线（P1 框架层）

对齐 DeepSeek Harness 的「会话即事实源、Goal 续跑、工具流水线」模式：

```bash
qiaodoumay session ls                 # 会话列表（JSONL 落盘 ~/.qiaodoumay/sessions/）
qiaodoumay session show <id>          # 回放某次 agent/plan 的工具调用与结果
qiaodoumay goal set "<长目标>" --max-rounds 5   # 设置跨轮次目标
qiaodoumay goal status                # 查看目标状态（进行中/已完成/受阻）
qiaodoumay agent --goal --yes         # 无新需求时自动续跑上次目标
qiaodoumay goal clear / done          # 清除 / 手动完成
```

- `plan` / `agent` 每次运行自动写入会话日志（含每条 CLI 命令、成功/失败、最终答复），失败也留痕
- `agent` 结束后用画布校验自动推进目标状态（达成→complete；未达成→继续；抛错→blocked）
- 工具流水线（`lib/pipeline.mjs`）统一收口：审计日志 + 可重试错误自动重试 + 超时兜底

## DSH 集成（本机 DeepSeek Harness GUI 直接控制画布）

已注册为 DSH skill（用户级 `~/.dsh/skills/qiaodoumay-canvas/SKILL.md` 与项目级 `.dsh/skills/`）：
在这个 GUI 里提到「画布/生成图片/批量出图」时，智能体会按技能加载并直接用 bash 调
`node D:/简易版/jianyiban/cli/qiaodoumay-cli/bin/qiaodoumay.mjs <命令> --json` 控制画布。

## 内置 Chat Agent 接入 CLI（画布侧栏）

画布侧栏 Chat Agent 的**写操作默认走 qiaodoumay CLI**（应用侧已接线）：

- 执行链路：Chat Agent → `run_qiaodoumay_cli`（Tauri/Electron 原生命令）→ `node bin/qiaodoumay.mjs <命令>` → 本地桥 `/agent/action`
- 侧栏步骤会显示真实命令，例如 `qiaodoumay create gen-image --name … --settings-json <json> --json`
- CLI 不可用/未 link/命令失败时**自动回退内置执行**，画布操作不中断
- 前置条件：本机已安装 Node，且已运行过 `qiaodoumay link`（连接画布一次）

开关（localStorage）：

```js
localStorage.setItem('qiaodoumay_cli_mode', 'off')    // 全部走内置，不调 CLI
localStorage.setItem('qiaodoumay_cli_mode', 'write')  // 写操作走 CLI（默认）
```

应用侧文件：`src/utils/qdmCli.ts`（映射与执行）、`src/App.tsx`（bridge.executeAction 接线 + 内置回退）、
`src/services/canvasChatAgent.service.ts`（步骤显示 CLI 命令）、`src-tauri/src/qdm_cli.rs`（原生执行器，异步 + 超时 + 进程树清理）。

## 安全边界

- 只走本地桥 `127.0.0.1:47328`，**不安装、不调用任何 MCP**（与画布 `agentTransportPolicy` 一致）。
- `/state` 是安全摘要：不暴露完整 prompt、密钥、隐藏字段；CLI 不尝试绕过。
- settings 只允许画布公开的生成参数白名单，禁止 `token/apikey/password/secret` 等字段。
- 令牌明文存于用户主目录私有文件（0600），请勿提交或外传。

## 目录结构

```text
cli/qiaodoumay-cli/
├── bin/qiaodoumay.mjs        # 入口
├── lib/
│   ├── cli.mjs               # 参数分发
│   ├── args.mjs              # 零依赖参数解析
│   ├── config.mjs            # ~/.qiaodoumay/config.json + 环境变量
│   ├── bridge.mjs            # 本地桥客户端 + 4 行连接说明校验
│   ├── actions.mjs           # 信封构建 + 画布规则校验
│   ├── capabilities.mjs      # 能力消化 + LLM 提示词摘要
│   ├── state.mjs             # find/lineage/compact/summary
│   ├── llm.mjs               # OpenAI 兼容 Chat Completions
│   ├── confirm.mjs           # TTY 确认 / ask_user
│   ├── agent.mjs             # 智能工具循环 + verify
│   └── commands.mjs          # 全部子命令
├── test/                     # node:test 单元测试
├── SKILL.md                  # Agent 用技能说明
├── references/commands.md    # 命令手册
└── README.md
```

## 测试

### 首页 Harness 插件

工具页支持 npm 包名、GitHub 仓库和本地绝对目录，安装源可选 npm、npmmirror 或自定义源。
每个首页对话使用独立安装目录；不会修改项目依赖或 DeepSeek 的 profile。
安装不执行生命周期脚本，安装后默认停用。纯 Cordis 包可以安装，但需要画布适配才能启用，不能直接运行其前端投影或宿主服务。

可执行的工具插件在 `package.json` 中声明：

```json
{
  "name": "my-atelier-plugin",
  "version": "1.0.0",
  "type": "module",
  "atelierHarness": {
    "version": 1,
    "entry": "./index.mjs",
    "tools": [{ "name": "hello", "description": "返回问候", "parameters": { "type": "object", "properties": {} } }]
  }
}
```

入口导出 `async function runTool(name, args, context)`，返回可 JSON 序列化的结果；`context` 包含 `workspaceRoot` 和 `scope`。
插件以独立 Node 进程执行，工具名称自动加前缀，沿用会话授权审查，支持停止和 60 秒超时。进程隔离不等于安全沙箱：只启用可信插件。
从源码开发时可运行 `node --test cli/qiaodoumay-cli/lib/harness-plugins.test.mjs` 验证本地安装与调用。

```bash
cd cli/qiaodoumay-cli
npm test        # node --test test/*.test.mjs
```

## 故障排查

- `无法连接本地桥`：画布桌面端未启动 / 端口 47328 未监听。
- `401`：token 不匹配，重新 `qiaodoumay link`。
- `403 agent not linked`：连接说明必须与画布「复制连接说明」**逐字一致**（4 行），重新复制再 link。
- `create_image_series count=0`：payload 未包裹（业务字段必须在 `payload` 内）或 prompts 为空；用 `--dry-run` 检查信封。
- 中文乱码：确认终端/文件为 UTF-8；CLI 内部固定 `application/json; charset=utf-8`。
