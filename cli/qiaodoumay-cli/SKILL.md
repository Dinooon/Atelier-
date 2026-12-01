---
name: qiaodoumay-cli
description: >-
  Use when an agent needs to control the 桥豆麻衣画布 (tuai canvas) — reading canvas state,
  finding nodes, creating/connecting/running generation nodes, or planning/executing a
  user creative request — through the qiaodoumay CLI wrapping the localhost bridge.
---

# qiaodoumay-cli（桥豆麻衣画布 Agent CLI）

Use this skill when the user wants to operate the 桥豆麻衣画布 (infinite AI canvas for image/video
generation): check what is on the canvas, create nodes, connect references, run generations,
batch image-to-image, or turn a free-form creative request into canvas actions.

The CLI talks only to the canvas built-in localhost bridge
(`http://127.0.0.1:47328/agent/*`). For scoped project operations, real image reading and generation completion receipts, prefer the new Canvas MCP described in `../../docs/canvas-mcp.md` when it is connected. Do not use the retired canvas MCP executable.

## Connection flow (once per session)

1. Ask the user to copy the 4-line connection instructions from the canvas app
   （画布「智能生产 → 自动运行 → 本机 API / MCP」→「CLI」）.
2. Run:

```bash
qiaodoumay link "<粘贴画布复制连接说明的 4 行原文>"
qiaodoumay doctor
```

3. If `qiaodoumay` is not installed, run with the repo path:
   `node cli/qiaodoumay-cli/bin/qiaodoumay.mjs <命令>`.

## Default workflow

1. Read the canvas: `qiaodoumay state --scope overview` (or `--json` for machine output).
2. Locate real node ids: `qiaodoumay find <关键词> [--type gen-image]` / `qiaodoumay show <nodeId> --lineage`.
3. Choose the narrowest operation:
   - Single image: `create` → `connect` → `run`.
   - Batch image-to-image on one reference: one `series` call (create_image_series), do not loop manually.
   - Batch actions: `batch <file.json>`.
4. Prefer `--dry-run` before any write to inspect the exact envelope.
5. Read `qiaodoumay state` again to confirm generation status and errors.

## Smart mode

For complex or vague requests, let the canvas model do the planning/execution:

```bash
qiaodoumay llm-config --base-url <url> --api-key <key> --model <model>   # once
qiaodoumay plan  "<用户需求>"        # plan only, no canvas mutation
qiaodoumay agent "<用户需求>" --yes  # plan + execute within canvas rules
qiaodoumay verify "<目标描述>"       # post-check against the goal
```

The agent loop reads `/capabilities` + `/state`, gets the canvas rules (action whitelist,
connection rules, batch guidance, platform groups, transport policy) in its system prompt, and
executes only whitelisted actions via `POST /action` with the `{action, payload}` envelope.

Every agent tool action is executed by shelling out to the real `qiaodoumay` CLI
(subprocess), so the model literally calls the canvas CLI capability and the step log shows
the exact command. It mirrors the in-app Chat Agent: intent detection (batch/quantity/multi-ref/redesign gates),
creative project plans (`upsert_creative_project_plan` / `advance_creative_project_task`),
generation prefs (`set_gen_prefs` / `get_gen_prefs`), skill loading (`load_skill`),
`ask_user` choice gates, project report, and post-run verification with one auto-repair round.

Run `qiaodoumay project` to review the last saved plan and `qiaodoumay prefs` to manage
generation preferences.

## Safety rules

- This CLI uses the localhost bridge. Its successful action response only acknowledges receipt; do not claim a generation is complete from that response. Use Canvas MCP task receipts for verified completion.
- Writes must use the envelope `{ action, payload }` — business fields inside `payload`.
- Chinese text must be UTF-8; do not use PowerShell `ConvertTo-Json`.
- `delete_node` / `cleanup_orphan_nodes` are destructive — confirm with the user first
  (CLI prompts in TTY; use `--yes` only after user approval).
- `/state` is a safe summary: never expect full prompts/secrets; never try to bypass it.
- Multi-image image-to-image prefers `series` (create_image_series) over manual loops.
- Do not create many empty nodes and run them later; create → connect → run per item.

## Output contract

`--json` prints `{ ok, command, request?, data?, error? }`; `--dry-run` prints the exact
request envelope without sending.

## References

- Command reference and examples: [references/commands.md](references/commands.md)
- Implementation notes: [README.md](README.md)
