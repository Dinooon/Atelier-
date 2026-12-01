/**
 * 能力清单消化：从 GET /capabilities 提取 Agent 需要的画布规则
 */
export function digestCapabilities(caps) {
  if (!caps || caps.ok === false) return null;
  return {
    version: caps.version,
    actions: caps.actions || [],
    nodes: (caps.nodes || []).map((n) => ({
      type: n.type,
      label: n.label,
      purpose: n.purpose,
      canCreate: Boolean(n.canCreate),
      canUpdate: Boolean(n.canUpdate),
      publicParams: n.publicParams || [],
      uiControls: n.uiControls || [],
    })),
    creatableNodes: (caps.nodes || []).filter((n) => n.canCreate),
    connections: caps.connections || [],
    connectionRules: caps.connectionRules || [],
    generationModes: caps.generationModes || [],
    canvasBehaviors: caps.canvasBehaviors || [],
    batch: caps.batchExecution || null,
    workflows: caps.workflows || [],
    platformGroups: caps.platformGroups?.options || [],
    actionEnvelope: caps.actionEnvelope || null,
    transport: caps.agentTransportPolicy || null,
  };
}

export function getWorkflowHint(caps, id) {
  const d = digestCapabilities(caps);
  if (!d) return null;
  return (
    d.workflows.find((w) => w.id === id) ||
    d.generationModes.find((m) => m.id === id) ||
    null
  );
}

export function nodeTypeInfo(caps, type) {
  const d = digestCapabilities(caps);
  return d?.nodes.find((n) => n.type === type) || null;
}

export function connectionRule(caps, toType) {
  const d = digestCapabilities(caps);
  if (!d) return null;
  return d.connectionRules.find((r) => r.to === toType) || null;
}

export function isConnectionAllowed(caps, fromType, toType) {
  const d = digestCapabilities(caps);
  if (!d) return true;
  const rule = d.connectionRules.find((r) => r.to === toType);
  if (rule) return rule.allowedFrom.includes(fromType);
  return d.connections.some((c) => c.from === fromType && c.to === toType);
}

/** 生成给 LLM 的系统提示词片段（画布规则摘要） */
export function summarizeForPrompt(caps) {
  const d = digestCapabilities(caps);
  if (!d) return '（capabilities 不可用）';
  const lines = [];
  lines.push('# 画布能力摘要（GET /capabilities）');
  lines.push('');
  lines.push('## 动作白名单（只能通过这些动作操作画布）');
  lines.push(d.actions.join(', ') || '（无）');
  lines.push('');
  lines.push('## 可创建节点');
  for (const n of d.creatableNodes) {
    lines.push(`- ${n.type}（${n.label}）：${n.purpose || ''} publicParams=[${(n.publicParams || []).join(', ')}]`);
  }
  lines.push('');
  lines.push('## 连线规则');
  if (d.connectionRules.length) {
    for (const r of d.connectionRules) {
      lines.push(`- 到 ${r.to}：允许来自 [${(r.allowedFrom || []).join(', ')}]${r.maxReferenceIncoming ? `，最多 ${r.maxReferenceIncoming} 条参考入线` : ''}；${r.summary || ''}`);
    }
  } else {
    for (const c of d.connections) lines.push(`- ${c.from} → ${c.to}：${c.purpose || ''}`);
  }
  lines.push('');
  if (d.generationModes.length) {
    lines.push('## 生成模式');
    for (const m of d.generationModes) {
      lines.push(`- ${m.id}（${m.name}）：${m.summary || ''} nodes=[${(m.nodes || []).join(', ')}]`);
    }
    lines.push('');
  }
  if (d.workflows.length) {
    lines.push('## 工作流');
    for (const w of d.workflows) {
      lines.push(`- ${w.id}（${w.name}）：${w.summary || ''}${w.requiresUserConfirmationBeforeRun ? '（执行前需用户确认）' : ''}`);
    }
    lines.push('');
  }
  if (d.batch?.safeLoopGuidance?.length) {
    lines.push('## 批量执行指导（必须遵守）');
    for (const g of d.batch.safeLoopGuidance) lines.push('- ' + g);
    lines.push('');
  }
  if (d.platformGroups.length) {
    lines.push('## 模型 Key 分组');
    lines.push('用户说「用 xxx 分组的 key」时 settings.platformGroup 取值：');
    for (const p of d.platformGroups) {
      lines.push(`- ${p.label || p.value} → value=${p.value}`);
    }
    lines.push('');
  }
  if (d.transport) {
    lines.push('## 传输规则（必须遵守）');
    if (d.transport.mode) lines.push('- mode: ' + d.transport.mode);
    for (const r of d.transport.rules || []) lines.push('- ' + r);
    lines.push('');
  }
  return lines.join('\n');
}

export function listCapabilitiesText(caps, { nodeType } = {}) {
  const d = digestCapabilities(caps);
  if (!d) return 'capabilities 不可用';
  const lines = [];
  lines.push(`画布 Agent 能力 v${d.version || '?'}（actions: ${d.actions.length}，节点类型: ${d.nodes.length}，工作流: ${d.workflows.length}）`);
  lines.push('');
  lines.push('动作: ' + d.actions.join(', '));
  lines.push('');
  lines.push('节点类型:');
  for (const n of d.nodes) {
    if (nodeType && n.type !== nodeType) continue;
    lines.push(`- ${n.type} [${n.canCreate ? '可创建' : '只读'}/${n.canUpdate ? '可更新' : '只读'}] ${n.label}`);
    lines.push(`  ${n.purpose || ''}`);
    if (n.canCreate && n.publicParams.length) {
      lines.push(`  publicParams: ${n.publicParams.join(', ')}`);
    }
    if (n.uiControls.length) {
      for (const c of n.uiControls) lines.push(`  · ${c.label}: ${c.summary || ''}`);
    }
  }
  lines.push('');
  lines.push('连线规则:');
  for (const r of d.connectionRules) {
    lines.push(`- 到 ${r.to}：允许 [${(r.allowedFrom || []).join(', ')}] ${r.summary || ''}`);
  }
  lines.push('');
  lines.push('工作流:');
  for (const w of d.workflows) {
    lines.push(`- ${w.id}: ${w.summary || ''}`);
  }
  return lines.join('\n');
}
