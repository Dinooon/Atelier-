/**
 * 动作信封构建与画布规则校验
 * 对齐 src/config/canvasAgentCapabilities.ts 的 CODEX_CREATABLE_NODE_TYPES /
 * CODEX_PUBLIC_SETTINGS_KEYS 与 src-tauri/src/local_bridge.rs 的 ALLOWED_AGENT_ACTIONS
 */

export const ALLOWED_ACTIONS = [
  'create_node',
  'update_node',
  'connect_nodes',
  'connect_multi_refs',
  'select_node',
  'run_generation',
  'delete_node',
  'cleanup_orphan_nodes',
  'batch_actions',
  'create_image_series',
];

export const CREATABLE_TYPES = [
  'input-image',
  'text-node',
  'gen-image',
  'gen-video',
  'preview',
  'custom-agent',
];

/** public settings 白名单（只放生成参数，不放密钥） */
export const PUBLIC_SETTINGS_KEYS = new Set([
  'model', 'ratio', 'resolution', 'duration', 'batchCount', 'batchSize', 'chatModel', 'text',
  'useOss', 'ossUploadEnabled', 'isAsync', 'run', 'seedanceVolcIsUploadAsset',
  'seedanceVolcGenerateAudio', 'seedanceGenerateAudio', 'mediaType', 'platformGroup',
  'gptImage2Resolution', 'gptImage2AspectRatio', 'gptImage2CustomSize', 'gptImageQuality',
  'gptImageModeration', 'gptImageBackground', 'gptImageOutputFormat', 'falSyncMode',
  'gptImageInputFidelity', 'grokImageQuality', 'mjVersion', 'huyaMjVersion', 'mjMode', 'mjMotion',
  'mjOrefUrl', 'mjSrefUrl', 'falSafetyTolerance', 'falEnableWebSearch', 'negativePrompt', 'seed',
  'imageCount', 'maxImages', 'useAsyncMode', 'imageAsyncMode', 'enableInterleave', 'useStream',
  'referenceImages', 'inputImageOrder', 'multiAngle', 'lighting', 'cinemaConfig', 'movementConfig',
  'seedanceVolcMcpWebSearch', 'seedanceVolcNsfw', 'seedanceVolcCameraFixed', 'seedanceOutputFormat',
  'seedanceMaterials', 'wan27ThinkingMode', 'huyaWanAudio', 'promptExtend', 'huyaWanWatermark',
  'wan26MultiShot', 'wan26AudioConfig', 'wan26Resolution', 'huyaKlingSound', 'klingV3Sound',
  'klingV26Sound', 'klingV25Resolution', 'klingV26Resolution', 'klingV3MultiShot', 'klingV3ShotType',
  'klingV3MultiPrompt', 'klingSubjects', 'klingImages', 'klingVideoUrl', 'klingVideoReferType',
  'klingVideoSegment', 'klingMotionControlMode', 'klingMotionControlCharacterOrientation',
  'klingMotionControlWatermarkEnabled', 'klingVideoKeepSound', 'veoFramesMode', 'veoGenerateAudio',
  'isHD', 'characterId',
  'voiceId', 'speechTaskMode', 'speechSpeed', 'speechVol', 'speechPitch', 'emotion',
  'languageBoost', 'audioSampleRate', 'audioBitrate', 'audioFormat', 'audioChannel',
  'speechCloneVoiceId', 'speechCloneSourceData', 'speechCloneSourceUrl', 'speechCloneAssetId',
  'speechCloneFileId', 'seedAudioFormat', 'seedAudioSampleRate', 'seedAudioSpeechRate',
  'seedAudioLoudnessRate', 'seedAudioPitchRate',
  'mode', 'lyrics', 'instrumentalDescription', 'tags', 'title', 'continueClipId', 'clipId',
  'continueAt', 'isInstrumental', 'refAudioUsage', 'continueAudioPublicUrl', 'coverUploadUrl',
  'audioUrl', 'audioDescription',
  'projectAssetRole', 'projectVersionGroup', 'projectAssetNote', 'disableThumbnailCreationOnImport',
]);

export class ActionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ActionError';
  }
}

export function assertActionAllowed(action) {
  if (!ALLOWED_ACTIONS.includes(action)) {
    throw new ActionError(`动作不在白名单：${action}（允许：${ALLOWED_ACTIONS.join(', ')}）`);
  }
}

export function assertCreatableType(type) {
  if (!CREATABLE_TYPES.includes(type)) {
    throw new ActionError(`节点类型不可由 Agent 创建：${type}（可创建：${CREATABLE_TYPES.join(', ')}）`);
  }
}

export function assertPublicSettings(settings) {
  if (!settings || typeof settings !== 'object') return;
  for (const key of Object.keys(settings)) {
    if (key.startsWith('_')) {
      throw new ActionError(`settings 含下划线私有字段：${key}（禁止）`);
    }
    if (!PUBLIC_SETTINGS_KEYS.has(key)) {
      throw new ActionError(`settings 含未公开字段：${key}（只允许画布 capabilities 公开的生成参数）`);
    }
  }
}

export function assertNodeId(nodeId) {
  if (!nodeId || typeof nodeId !== 'string' || !nodeId.trim()) {
    throw new ActionError('缺少 nodeId：请先用 qiaodoumay state / find 定位真实节点 id');
  }
}

export function assertPromptsList(prompts) {
  if (!Array.isArray(prompts) || prompts.length === 0) {
    throw new ActionError('prompts 必须是非空数组');
  }
  for (const p of prompts) {
    const text = typeof p === 'string' ? p : p?.prompt;
    if (!text || !String(text).trim()) {
      throw new ActionError('prompts 每项必须包含非空 prompt');
    }
  }
}

export function buildEnvelope(action, payload) {
  assertActionAllowed(action);
  return { action, payload };
}

export function createNode({ type, nodeName, prompt, x, y, width, height, settings, ...rest }) {
  assertCreatableType(type);
  const payload = { type };
  if (nodeName) payload.nodeName = String(nodeName);
  if (prompt) payload.prompt = String(prompt);
  for (const [k, v] of Object.entries(rest)) {
    if (v !== undefined && v !== null) payload[k] = v;
  }
  if (x !== undefined && x !== null) payload.x = Number(x);
  if (y !== undefined && y !== null) payload.y = Number(y);
  if (width !== undefined && width !== null) payload.width = Number(width);
  if (height !== undefined && height !== null) payload.height = Number(height);
  if (settings && Object.keys(settings).length) {
    assertPublicSettings(settings);
    payload.settings = settings;
  }
  return buildEnvelope('create_node', payload);
}

export function updateNode({ nodeId, prompt, settings, ...rest }) {
  assertNodeId(nodeId);
  const payload = { nodeId };
  if (prompt) payload.prompt = String(prompt);
  for (const [k, v] of Object.entries(rest)) {
    if (v !== undefined && v !== null) payload[k] = v;
  }
  if (settings && Object.keys(settings).length) {
    assertPublicSettings(settings);
    payload.settings = settings;
  }
  return buildEnvelope('update_node', payload);
}

export function connectNodes({ from, to, inputType, referenceRole }) {
  assertNodeId(from);
  assertNodeId(to);
  const payload = { from, to };
  if (inputType) payload.inputType = String(inputType);
  if (referenceRole) payload.referenceRole = String(referenceRole);
  return buildEnvelope('connect_nodes', payload);
}

export function connectMultiRefs({ to, fromNodes, referenceRole }) {
  assertNodeId(to);
  if (!Array.isArray(fromNodes) || fromNodes.length === 0) {
    throw new ActionError('connect-multi 需要至少一个 --from 节点');
  }
  const payload = { to, fromNodes };
  if (referenceRole) payload.referenceRole = String(referenceRole);
  return buildEnvelope('connect_multi_refs', payload);
}

export function runGeneration({ nodeId, prompt }) {
  assertNodeId(nodeId);
  const payload = { nodeId };
  if (String(prompt || '').trim()) payload.prompt = String(prompt).trim();
  return buildEnvelope('run_generation', payload);
}

export function deleteNode({ nodeId }) {
  assertNodeId(nodeId);
  return buildEnvelope('delete_node', { nodeId });
}

export function cleanupOrphanNodes({ nodeIds } = {}) {
  const payload = {};
  if (Array.isArray(nodeIds) && nodeIds.length) payload.nodeIds = nodeIds;
  return buildEnvelope('cleanup_orphan_nodes', payload);
}

export function selectNode({ nodeId, focus }) {
  assertNodeId(nodeId);
  const payload = { nodeId };
  if (focus !== undefined) payload.focus = Boolean(focus);
  return buildEnvelope('select_node', payload);
}

export function batchActions({ actions }) {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new ActionError('batch 需要非空 actions 数组');
  }
  if (actions.length > 32) throw new ActionError('batch_actions 最多 32 条');
  return buildEnvelope('batch_actions', { actions });
}

export function createImageSeries({ referenceNodeId, prompts, model, ratio, resolution, platformGroup, columns }) {
  assertNodeId(referenceNodeId);
  assertPromptsList(prompts);
  const payload = {
    referenceNodeId,
    prompts: prompts.map((p) => (typeof p === 'string' ? { prompt: p } : p)),
  };
  if (model) payload.model = String(model);
  if (ratio) payload.ratio = String(ratio);
  if (resolution) payload.resolution = String(resolution);
  if (platformGroup) payload.platformGroup = String(platformGroup);
  if (columns !== undefined && columns !== null) payload.columns = Number(columns);
  return buildEnvelope('create_image_series', payload);
}
