# qiaodoumay 命令参考

全局参数：`--json` 稳定 JSON 输出；`--dry-run` 只打印信封不发送；`--yes` 跳过确认；`--help`。

## 连接与状态

### link
在画布「智能生产 → 自动运行 → 本机 API / MCP」点击「CLI」，粘贴复制的 4 行原文，连接本地桥（逐字校验）。

```bash
qiaodoumay link "<4 行原文>"
qiaodoumay link --instructions "<4 行原文>"
```

### doctor
自检 health → capabilities → connect → state。

```bash
qiaodoumay doctor
```

### status / logout
查看配置与桥接状态；清除 token。

```bash
qiaodoumay status
qiaodoumay logout
```

## 读取

### state
读画布安全摘要。

```bash
qiaodoumay state                    # 人类可读摘要
qiaodoumay state --json             # 完整安全摘要 JSON
qiaodoumay state --scope selection  # 当前选择
qiaodoumay state --scope viewport   # 当前视口
qiaodoumay state --scope lineage <nodeId>
qiaodoumay state --filter type=gen-image --filter onlyOrphan=true
qiaodoumay state --node-ids n1 n2 n3 --json
```

### find
按名称/提示词片段搜索节点，返回真实 nodeId。

```bash
qiaodoumay find logo
qiaodoumay find 狐狸 --type gen-image --limit 10
```

### show
节点详情与上下游血缘。

```bash
qiaodoumay show <nodeId>
qiaodoumay show <nodeId> --lineage
```

### capabilities / models / schema
能力清单、可见模型、动作信封模板。

```bash
qiaodoumay capabilities --quick
qiaodoumay capabilities --node gen-image
qiaodoumay models --media image
qiaodoumay schema create_image_series
```

## 写入

### create
创建节点（可创建类型：input-image / text-node / gen-image / gen-video / preview / custom-agent）。

```bash
qiaodoumay create text-node --name 剧本 --prompt "第一幕…"
qiaodoumay create input-image --name 参考图 --url https://… --x 0 --y 0
qiaodoumay create gen-image --name 主图 --prompt "一只红色狐狸" --model nano-banana --ratio 16:9 --resolution 1K --x 400 --y 0 --dry-run
qiaodoumay create gen-video --name 镜头1 --prompt "狐狸奔跑" --model <model> --ratio 16:9 --duration 5
```

### update
更新节点参数/提示词。

```bash
qiaodoumay update <nodeId> --prompt "新提示词" --model nano-banana --ratio 1:1
qiaodoumay update <nodeId> --settings-json ./settings.json
```

### connect / connect-multi
连线与多参考连线。

```bash
qiaodoumay connect <fromId> <toId>
qiaodoumay connect <fromId> <toId> --role style
qiaodoumay connect-multi --to <genId> --from <refA> --from <refB> --role primary
```

### run / select

```bash
qiaodoumay run <nodeId>
qiaodoumay select <nodeId> --focus
```

### delete / cleanup（破坏性，需确认）

```bash
qiaodoumay delete <nodeId>          # TTY 交互确认
qiaodoumay delete <nodeId> --yes    # 用户已批准后
qiaodoumay cleanup --yes            # 清理孤立参考图
```

### batch
批量动作文件：`{ "actions": [{ "action": "…", "payload": {…} }, …] }` 或数组。

```bash
qiaodoumay batch ./batch.json --dry-run
```

### series（create_image_series）
同一参考图批量图生图。

```bash
qiaodoumay series --reference <input-image id> --prompt "姿势A" --prompt "姿势B" --prompt "姿势C" --model nano-banana --ratio 16:9
qiaodoumay series --reference <id> --prompts-file ./prompts.json --columns 3 --dry-run
```

## 智能模式

### llm-config
保存智能模式 LLM 配置（OpenAI 兼容 /chat/completions）。

```bash
qiaodoumay llm-config --base-url https://ai.comfly.org --api-key <key> --model gemini-3.5-flash
```

### plan（只读，不改画布）
画布模型理解需求并产出可执行步骤计划。

```bash
qiaodoumay plan "用参考图 logo 批量生成 4 张不同姿势的角色图"
```

### agent（规划 + 执行）
画布模型读 capabilities/state → 规划 → 在画布规则内逐步执行 → 汇报。
工具动作会通过 subprocess 调用真实 `qiaodoumay` 命令（步骤日志显示完整命令），
批量/图生图系列会自动生成临时 JSON 文件再调用 `batch`/`series`。

```bash
qiaodoumay agent "…" --yes
qiaodoumay agent "…" --dry-run --yes   # 只看它会做什么
qiaodoumay agent "…" --max-rounds 20 --llm-model gemini-3.5-flash
```

### verify
按目标关键词核对画布结果。

```bash
qiaodoumay verify "4 张角色图"
```

### prefs / project
生成偏好与上次计划。

```bash
qiaodoumay prefs --model nano-banana --ratio 16:9 --batch-count 4
qiaodoumay prefs --model "" --ratio ""            # 清空
qiaodoumay project [--json]
qiaodoumay agent "…" --use-plan --yes             # 参考上次计划执行
```

## 环境变量

| 变量 | 作用 |
|---|---|
| `QDMY_BASE_URL` | 桥接地址（默认 http://127.0.0.1:47328/agent） |
| `QDMY_TOKEN` | 桥接 token |
| `QDMY_LLM_BASE_URL` | 智能模式 LLM 地址（默认 https://ai.comfly.org） |
| `QDMY_LLM_API_KEY` | 智能模式 LLM key |
| `QDMY_LLM_MODEL` | 智能模式 LLM 模型（默认 gemini-3.5-flash） |
| `QDMY_AUTO_CONFIRM=1` | 跳过写操作确认 |

## 常见错误

| 现象 | 原因与处理 |
|---|---|
| 401 | token 不匹配，重新 link |
| 403 agent not linked | 连接说明非逐字一致，重新复制 4 行原文 |
| 400 missing action / action not allowed | 动作不在白名单，查看 capabilities |
| create_image_series count=0 | payload 未包裹或 prompts 为空，用 --dry-run 检查 |
| 中文问号 ??? | 非 UTF-8，CLI 已固定 UTF-8，检查终端编码 |
