/**
 * 创意意图识别 —— 与画布内置 Chat Agent 对齐
 * 移植自 src/utils/chatAgentCreativeIntent.ts
 */

export function isAgentUserSelectionText(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return false;
  if (/^选择\s*[A-Da-d](?:\s*[·｜|:：\-—].*)?$/i.test(trimmed)) return true;
  if (/^选择\s*Level\s*[1-5]$/i.test(trimmed)) return true;
  return /^(确认|确定|确认生成|取消|直接生成|开始执行|继续|继续调整|继续生成)$/i.test(trimmed);
}

/** 用户已点选方向 / 确认执行，可进入画布生成 */
export function isRedesignExecutionApproved(userText) {
  const trimmed = String(userText || '').trim();
  if (!trimmed) return false;
  if (/^选择\s*[A-Da-d]/i.test(trimmed)) return true;
  return /^(直接生成|开始执行|确认|确定|确认生成|继续生成)$/i.test(trimmed);
}

/** 用户明确跳过征询、要求马上出图 */
export function isSkipDesignInquiryIntent(userText) {
  const text = String(userText || '').trim();
  if (!text) return false;
  return (
    /^(直接生成|立即生成|马上生成|不用问|别问了|直接做|按这个生成|就用这个|按我说的生成)/i.test(text) ||
    /不用(?:再)?问|别(?:再)?问了|跳过(?:征询|确认|选项)|直接(?:出图|生成|做)/i.test(text)
  );
}

/**
 * 海报 / 封面 / 主题设计等创意首轮：应先 ask_user 再生成。
 * 不含「重新设计」（由 isRedesignIntent 覆盖）。
 */
export function isCreativeDesignBriefIntent(userText) {
  const text = String(userText || '').trim();
  if (!text) return false;
  if (isAgentUserSelectionText(text)) return false;
  if (isRedesignExecutionApproved(text)) return false;
  if (isSkipDesignInquiryIntent(text)) return false;
  if (isStyleContinuationIntent(text)) return false;
  if (isSimilarVariationIntent(text)) return false;
  if (isRedesignIntent(text)) return false;
  // 纯分析问答：不强制征询
  if (/^(分析|看看|描述一下|这是什么|讲讲|解读)/.test(text) && !/设计|海报|封面|生成|做一/.test(text)) {
    return false;
  }
  return /设计|海报|封面|主视觉|KV|做一[张版个]|帮我做|帮我设计|出一[张版]|来一[张版]|做个|做张|主题海报|主题封面|宣传图|买量图/i.test(text);
}

/** 一套资产类任务需要“风格基准 → 计划 → 分批确认”，不强制套用海报 A/B/C 门禁。 */
export function isCreativeProjectBriefIntent(userText) {
  const text = String(userText || '').trim();
  if (!text || isAgentUserSelectionText(text) || isSkipDesignInquiryIntent(text)) return false;
  return (
    /(?:制作|做|生成).*(?:一套|一组|一批).*(?:素材|资产|角色|场景|道具|武器|装备|UI|图标)|(?:一套|一组|一批).*(?:素材|资产|角色|场景|道具|武器|装备|UI|图标)/i.test(
      text,
    )
  );
}

/**
 * 创意设计或重新设计首轮须先 ask_user 征询方向，禁止直接 run_generation。
 */
export function requiresRedesignDirectionGate(userText) {
  if (isRedesignExecutionApproved(userText) || isAgentUserSelectionText(userText)) return false;
  if (isSkipDesignInquiryIntent(userText)) return false;
  if (isStyleContinuationIntent(userText)) return false;
  if (isSimilarVariationIntent(userText)) return false;
  if (isRedesignIntent(userText)) return true;
  return isCreativeDesignBriefIntent(userText);
}

export function requiresDesignDirectionGate(userText) {
  return requiresRedesignDirectionGate(userText);
}

/**
 * 已有参考图，要求再出几张类似画面：走图生图执行，不要当成海报方向征询或资产计划。
 */
export function isSimilarVariationIntent(userText) {
  const text = String(userText || '').trim();
  if (!text || isAgentUserSelectionText(text) || isSkipDesignInquiryIntent(text)) return false;
  if (/重新设计|换一个?风格|换风格|全新设计|全新方案/.test(text)) return false;
  return (
    /类似的?画面|类似的?图|相似的?画面|几个类似|几张类似|再来几[张个]类似|照这个再|仿照这[张个]|这个风格再|类似.{0,16}(画面|海报|风格|构图)|[三四五六七八九十两\d]+\s*个类似|[三四五六七八九十两\d]+\s*张类似|同风格变体|风格变体/i.test(
      text,
    )
  );
}

/**
 * 「参考图一的画面，给图二做类似图一的变体」：风格参考 + 主体参考应同时连到同一 gen-image。
 */
export function detectStyleSubjectMultiRefIntent(userText, chatImageCount = 0) {
  const text = String(userText || '').trim();
  if (!text || chatImageCount < 2) return false;
  const mentionsTwoFigs =
    (/图\s*[一二12]/.test(text) && /图\s*[一二12]/.test(text.replace(/图\s*[一二12]/, ''))) ||
    (/图一/.test(text) && /图二/.test(text));
  const styleOntoSubject =
    /参考图[一二12].{0,24}(给|把|帮).{0,12}图[一二12]/.test(text) ||
    /把图[一二12].{0,16}(改成|做成|画成|变成).{0,16}图[一二12]/.test(text) ||
    /用图[一二12].{0,12}(风格|画面|画风).{0,16}图[一二12]/.test(text) ||
    /图[一二12]的(这个)?(画面|风格|画风).{0,24}图[一二12]/.test(text) ||
    /类似图[一二12]/.test(text);
  return mentionsTwoFigs && (styleOntoSubject || isSimilarVariationIntent(text));
}

const QTY_MAP = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

export function parseGenerationQuantity(userText) {
  const text = String(userText || '').trim();
  if (!text) return 0;
  const parseToken = (raw) => {
    if (/^\d+$/.test(raw)) {
      const n = parseInt(raw, 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    return QTY_MAP[raw] ?? 0;
  };
  const re = /([一二三四五六七八九十两]|\d+)\s*[张个幅组]/g;
  let best = null;
  let match;
  while ((match = re.exec(text))) {
    const value = parseToken(match[1] || '');
    if (value <= 0) continue;
    const start = Math.max(0, match.index - 16);
    const end = Math.min(text.length, match.index + match[0].length + 10);
    const ctx = text.slice(start, end);
    const before = text.slice(start, match.index);
    const after = text.slice(match.index + match[0].length, end);
    const attachmentOnly =
      /附件|参考|上传/.test(ctx) && !/(做|生成|出|画|来|设计|只要|只需)/.test(before + after);
    if (attachmentOnly) continue;
    let score = 1;
    if (/(做|生成|出|画|来|设计)/.test(before)) score += 5;
    if (/(只|仅|只要|只需)/.test(before) || (/就行|就好|即可|就够/.test(after) && /[张幅]/.test(match[0]))) {
      score += 10;
    }
    if (!best || score > best.score || (score === best.score && match.index > best.index)) {
      best = { value, score, index: match.index };
    }
  }
  return best?.value ?? 0;
}

export function detectBatchTaskIntent(userText, chatImageCount = 0) {
  const text = String(userText || '').trim();
  const requested = parseGenerationQuantity(text);
  const numberedBatch = requested >= 2 && /出图|生成|做|设计|买量|海报|封面|画|类似|同系列|变体|画面/i.test(text);
  const perAttachment =
    /每个|各出|各自出|分别出|分别生成|分别做|每张都|每张图都|每张附件|都[要来出]一张|都生成|逐一/.test(text);
  const multiKeywords =
    /每个|各出|分别|多张|批量|几种|多个|都[要来出]|逐一|全部|再来几张|多种|多角色|几个角色|每张|每张图|再出几张|再来几张|几个类似|几张类似|几个画面|几张画面/i.test(
      text,
    ) || numberedBatch;
  const multiImages = chatImageCount >= 2;
  const sharedMultiRef = detectStyleSubjectMultiRefIntent(text, chatImageCount);

  if (requested >= 1 && !perAttachment) {
    return { isBatch: requested >= 2, minExpected: requested };
  }
  if (requested >= 1 && perAttachment && multiImages) {
    const minExpected = Math.max(requested, chatImageCount);
    return { isBatch: minExpected >= 2, minExpected };
  }

  // 多个附件默认共同服务于一个成品；仅在用户明确分别/每张/批量/数量时多输出。
  const isBatch = multiKeywords || numberedBatch;
  let minExpected = 1;
  if (requested >= 2) {
    minExpected = requested;
  } else if (sharedMultiRef) {
    minExpected = 1;
  } else if (multiImages && (perAttachment || multiKeywords)) {
    minExpected = chatImageCount;
  } else if (multiKeywords) {
    minExpected = 2;
  }
  return { isBatch: isBatch || minExpected >= 2, minExpected };
}

export function isStyleContinuationIntent(userText) {
  return (
    /继续|同上|同样|统一风格|类似上面|上面的风格|照着|同款|延续|类似之前|跟上面|像上面|上一个|之前那张|刚才那张|上面的那种/i.test(
      String(userText || '').trim(),
    ) || isSimilarVariationIntent(userText)
  );
}

/** 用户明确要求换方向 / 重做，不得复制旧 prompt 或复用旧 gen-image */
export function isRedesignIntent(userText) {
  const text = String(userText || '').trim();
  if (!text) return false;
  if (isAgentUserSelectionText(text)) return false;
  if (isStyleContinuationIntent(text)) return false;
  return (
    /重新设计|换一个?风格|换风格|换个风格|换一种|另一套|全新设计|全新方案|不要.{0,8}(之前|上面|沿用|同样|那套)|别用.{0,8}(之前|上面|那套)|重做一?版|重新做一?张|重新做|换个方向|不同风格|另一种风格|改风格|改变风格|不要复制|别复制|重写提示词|换一套/i.test(
      text,
    )
  );
}

export function detectChatAgentCreativeIntent(userText) {
  if (isRedesignIntent(userText)) return 'redesign';
  if (isStyleContinuationIntent(userText)) return 'continuation';
  return 'default';
}

/** 生成意图摘要：批量 / 张数 / 多参考 / 创意类型 / 方向门禁（注入系统提示词） */
export function summarizeIntent(userText, chatImageCount = 0) {
  const text = String(userText || '').trim();
  const lines = [];
  lines.push('## 需求意图分析');
  if (!text) {
    lines.push('（未提供用户需求）');
    return lines.join('\n');
  }
  const quantity = parseGenerationQuantity(text);
  const batch = detectBatchTaskIntent(text, chatImageCount);
  const multiRef = detectStyleSubjectMultiRefIntent(text, chatImageCount);
  const creative = detectChatAgentCreativeIntent(text);
  const directionGate = requiresRedesignDirectionGate(text);
  const projectBrief = isCreativeProjectBriefIntent(text);
  lines.push(`- 创作意图：${creative === 'redesign' ? '重新设计（不要复用旧方案/旧 gen-image）' : creative === 'continuation' ? '延续/同风格' : '常规'}`);
  if (quantity > 0) lines.push(`- 张数：${quantity} 张（用户原话优先，不得少于）`);
  lines.push(`- 批量任务：${batch.isBatch ? `是（至少 ${batch.minExpected} 张）` : '否'}`);
  if (multiRef) lines.push('- 多参考图：风格参考 + 主体参考应同时连到同一 gen-image（connect_multi_refs）');
  if (projectBrief) lines.push('- 资产类任务：先建立风格基准与任务计划（upsert_creative_project_plan），分批确认后执行');
  if (directionGate) {
    lines.push('- ⚠ 设计方向门禁：首轮必须先 ask_user 征询方向（choiceType=design_direction），确认后再生成');
  }
  lines.push('- 数量规则：附件/参考图数量不覆盖用户原话张数；「做一张就行」= 1 张');
  return lines.join('\n');
}
