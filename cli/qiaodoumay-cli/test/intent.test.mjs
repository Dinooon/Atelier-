import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGenerationQuantity,
  detectBatchTaskIntent,
  detectStyleSubjectMultiRefIntent,
  requiresRedesignDirectionGate,
  isRedesignIntent,
  isStyleContinuationIntent,
  isCreativeProjectBriefIntent,
  detectChatAgentCreativeIntent,
  summarizeIntent,
} from '../lib/intent.mjs';

test('parseGenerationQuantity：张数解析（数字/中文/“就行”加分）', () => {
  assert.equal(parseGenerationQuantity('生成 3 张图'), 3);
  assert.equal(parseGenerationQuantity('帮我生成4张不同姿势的角色图'), 4);
  assert.equal(parseGenerationQuantity('做一张就行'), 1);
  assert.equal(parseGenerationQuantity('出三张'), 3);
  assert.equal(parseGenerationQuantity('我要两张图'), 2);
  assert.equal(parseGenerationQuantity('没有任何数量词'), 0);
});

test('detectBatchTaskIntent：批量判定与最小张数', () => {
  const batch = detectBatchTaskIntent('用参考图logo批量生成4张不同姿势的角色图', 1);
  assert.equal(batch.isBatch, true);
  assert.equal(batch.minExpected, 4);
  const single = detectBatchTaskIntent('做一张就行', 3);
  assert.equal(single.isBatch, false);
  assert.equal(single.minExpected, 1);
  const perAttachment = detectBatchTaskIntent('每张附件各出一张图', 3);
  assert.equal(perAttachment.isBatch, true);
  assert.equal(perAttachment.minExpected, 3);
  const sharedReferences = detectBatchTaskIntent('参考这两张图帮我设计一个UI', 2);
  assert.equal(sharedReferences.isBatch, false);
  assert.equal(sharedReferences.minExpected, 1);
  const followUp = detectBatchTaskIntent('UI样式要和图二一样，根据之前的参考角色来设计', 2);
  assert.equal(followUp.isBatch, false);
  assert.equal(followUp.minExpected, 1);
});

test('detectStyleSubjectMultiRefIntent：图一风格→图二主体', () => {
  assert.equal(detectStyleSubjectMultiRefIntent('参考图一的画面，给图二做类似图一的变体', 2), true);
  assert.equal(detectStyleSubjectMultiRefIntent('把图一改成图二的风格', 2), true);
  assert.equal(detectStyleSubjectMultiRefIntent('生成一张图', 2), false);
  assert.equal(detectStyleSubjectMultiRefIntent('图一风格图二主体', 1), false);
});

test('requiresRedesignDirectionGate：创意/重设计首轮需征询，明确指令跳过', () => {
  assert.equal(requiresRedesignDirectionGate('帮我设计一张电影海报'), true);
  assert.equal(requiresRedesignDirectionGate('重新设计这个logo'), true);
  assert.equal(requiresRedesignDirectionGate('直接生成一张海报'), false);
  assert.equal(requiresRedesignDirectionGate('继续之前的风格生成'), false);
  assert.equal(requiresRedesignDirectionGate('选择 A：极简风'), false);
});

test('isRedesignIntent / isStyleContinuationIntent', () => {
  assert.equal(isRedesignIntent('重新设计这个logo'), true);
  assert.equal(isRedesignIntent('换个风格重做'), true);
  assert.equal(isRedesignIntent('继续之前的风格'), false);
  assert.equal(isStyleContinuationIntent('继续之前的风格'), true);
  assert.equal(isStyleContinuationIntent('跟上面那张一样'), true);
});

test('isCreativeProjectBriefIntent：资产类任务', () => {
  assert.equal(isCreativeProjectBriefIntent('做一套角色素材'), true);
  assert.equal(isCreativeProjectBriefIntent('生成一组游戏道具图标'), true);
  assert.equal(isCreativeProjectBriefIntent('帮我设计一张海报'), false);
});

test('detectChatAgentCreativeIntent 分类', () => {
  assert.equal(detectChatAgentCreativeIntent('重新设计logo'), 'redesign');
  assert.equal(detectChatAgentCreativeIntent('继续之前的风格'), 'continuation');
  assert.equal(detectChatAgentCreativeIntent('生成一张猫的图'), 'default');
});

test('summarizeIntent 注入系统提示词的关键信息', () => {
  const s = summarizeIntent('用参考图logo批量生成4张不同姿势的角色图', 1);
  assert.match(s, /批量任务：是（至少 4 张）/);
  assert.match(s, /张数：4 张/);
  const gate = summarizeIntent('帮我设计一张海报', 0);
  assert.match(gate, /设计方向门禁/);
});
