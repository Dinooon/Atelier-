/**
 * /agent/state 安全摘要的查询助手：find / lineage / compact / summary
 */
const NODE_FIELDS = [
  'id', 'type', 'nodeName', 'x', 'y', 'width', 'height',
  'isGenerating', 'hasOutput', 'hasMedia', 'isOrphanRef', 'linkCount',
  'promptPreview', 'textPreview', 'errorMsg', 'model', 'ratio', 'resolution',
  'duration', 'platformGroup', 'isSelected', 'isInViewport',
];

export function findNodes(state, { query, types, limit = 20 } = {}) {
  const nodes = Array.isArray(state?.nodes) ? state.nodes : [];
  const q = String(query || '').trim().toLowerCase();
  let out = nodes;
  if (Array.isArray(types) && types.length) out = out.filter((n) => types.includes(n.type));
  if (q) {
    out = out.filter((n) =>
      String(n.nodeName || '').toLowerCase().includes(q) ||
      String(n.promptPreview || '').toLowerCase().includes(q) ||
      String(n.textPreview || '').toLowerCase().includes(q) ||
      String(n.id || '').toLowerCase().includes(q),
    );
  }
  return out.slice(0, limit);
}

export function getNode(state, nodeId) {
  return (state?.nodes || []).find((n) => n.id === nodeId) || null;
}

/** 上下游血缘：沿 connections BFS，最多 maxHops 跳 */
export function lineage(state, nodeId, maxHops = 2) {
  const nodes = state?.nodes || [];
  const conns = state?.connections || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set([nodeId]);
  const result = [];
  let frontier = [nodeId];
  for (let hop = 0; hop < maxHops && frontier.length; hop++) {
    const next = [];
    for (const id of frontier) {
      const node = byId.get(id);
      if (node && id !== nodeId) result.push(node);
      for (const c of conns) {
        const neighbor = c.from === id ? c.to : c.to === id ? c.from : null;
        if (neighbor && !seen.has(neighbor)) {
          seen.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }
  const connected = conns
    .filter((c) => c.from === nodeId || c.to === nodeId)
    .map((c) => ({
      id: c.id,
      from: c.from,
      to: c.to,
      direction: c.from === nodeId ? 'out' : 'in',
      referenceRole: c.referenceRole || null,
      inputType: c.inputType || null,
    }));
  return { node: byId.get(nodeId) || null, lineage: result, connections: connected };
}

export function compactState(state, { filters } = {}) {
  const out = {
    ok: true,
    version: state?.version ?? 1,
    projectName: state?.projectName || '未命名项目',
    projectId: state?.projectId ?? null,
    stateVersion: state?.stateVersion,
    updatedAt: state?.updatedAt,
    view: state?.view || null,
    selectedNodeId: state?.selectedNodeId ?? null,
    selectedNodeIds: state?.selectedNodeIds || [],
    nodeCount: state?.nodes?.length ?? 0,
    connectionCount: state?.connections?.length ?? 0,
  };
  let nodes = state?.nodes || [];
  if (filters?.type) nodes = nodes.filter((n) => n.type === filters.type);
  if (filters?.onlyInViewport) nodes = nodes.filter((n) => n.isInViewport);
  if (filters?.onlySelected) nodes = nodes.filter((n) => n.isSelected);
  if (filters?.onlyGenerating) nodes = nodes.filter((n) => n.isGenerating);
  if (filters?.onlyOrphan) nodes = nodes.filter((n) => n.isOrphanRef);
  out.nodes = nodes.map((n) => {
    const o = {};
    for (const f of NODE_FIELDS) if (n[f] !== undefined) o[f] = n[f];
    if (o.promptPreview) o.promptPreview = String(o.promptPreview).slice(0, 120);
    if (o.textPreview) o.textPreview = String(o.textPreview).slice(0, 120);
    return o;
  });
  out.connections = (state?.connections || []).map((c) => ({
    id: c.id, from: c.from, to: c.to,
    ...(c.referenceRole ? { referenceRole: c.referenceRole } : {}),
  }));
  out.visibleModels = state?.visibleModels || [];
  out.availableWorkflows = state?.availableWorkflows || [];
  out.generationTasks = state?.generationTasks || [];
  out.recentChanges = (state?.recentChanges || []).slice(0, 8);
  if (state?.projectIntelligence) {
    out.projectIntelligence = {
      phase: state.projectIntelligence.phase,
      summary: state.projectIntelligence.summary,
    };
  }
  return out;
}

/** 一行一节点的摘要（供模型快速扫画布） */
export function summarizeState(state) {
  const nodes = state?.nodes || [];
  const lines = [];
  lines.push(`项目：${state?.projectName || '未命名项目'}（${nodes.length} 节点 / ${state?.connections?.length || 0} 连线）`);
  const byType = {};
  for (const n of nodes) byType[n.type] = (byType[n.type] || 0) + 1;
  if (Object.keys(byType).length) {
    lines.push('类型分布: ' + Object.entries(byType).map(([t, c]) => `${t}×${c}`).join(', '));
  }
  const generating = nodes.filter((n) => n.isGenerating);
  if (generating.length) lines.push(`生成中: ${generating.map((n) => n.nodeName || n.id).join(', ')}`);
  const errors = nodes.filter((n) => n.errorMsg);
  if (errors.length) lines.push(`异常节点: ${errors.map((n) => `${n.nodeName || n.id}（${n.errorMsg}）`).join('; ')}`);
  const orphans = nodes.filter((n) => n.isOrphanRef);
  if (orphans.length) lines.push(`孤立参考图: ${orphans.map((n) => n.nodeName || n.id).join(', ')}`);
  lines.push('');
  for (const n of nodes) {
    const name = n.nodeName || n.id;
    const flags = [
      n.isGenerating ? '生成中' : null,
      n.hasOutput ? '有成图' : null,
      n.hasMedia ? '有素材' : null,
      n.isOrphanRef ? '孤立' : null,
      n.isSelected ? '已选' : null,
    ].filter(Boolean);
    lines.push(`- [${n.type}] ${name} @(${n.x},${n.y}) ${n.model ? '模型=' + n.model : ''}${n.platformGroup ? ' 分组=' + n.platformGroup : ''}${flags.length ? ' ' + flags.join('/') : ''}${n.promptPreview ? '｜' + n.promptPreview : ''}${n.errorMsg ? ' ⚠' + n.errorMsg : ''}`);
  }
  return lines.join('\n');
}
