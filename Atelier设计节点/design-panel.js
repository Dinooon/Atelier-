const atelierDesignFormPresets = [
  ['原型平衡', 0, 0],
  ['简洁几何', -75, -65],
  ['精密切面', -85, 75],
  ['柔和有机', 75, -55],
  ['雕塑曲面', 85, 78],
];
const atelierDesignPalettes = {
  '海岸对比': ['#244765', '#112a42', '#ccccce', '#efb31c'],
  '植物暖调': ['#657041', '#273d21', '#f8f0d4', '#d99b61', '#a7592a'],
  '青玉与珊瑚': ['#0e6b72', '#e5f0f2', '#df9278'],
  '金属中性': ['#282c2e', '#686f73', '#b8bfc1', '#ddd7c7'],
};
const atelierDesignViews = [
  ['正面', 0, 0], ['右前 45°', 45, 0], ['右侧', 90, 0], ['右后 45°', 135, 0],
  ['背面', 180, 0], ['左后 45°', -135, 0], ['左侧', -90, 0], ['左前 45°', -45, 0],
  ['俯视', 0, 90], ['仰视', 0, -35],
];
const atelierViewPoints = [
  [50, 8, -135, 30], [11, 29, -45, 30], [89, 29, 135, 30], [50, 50, 45, 25],
  [11, 71, -45, -25], [89, 71, 135, -25], [50, 92, 45, -25],
];
const atelierViewFaces = [
  [50, 29, 0, 90, 'top'], [30, 61, 0, 0, 'front'], [70, 61, 90, 0, 'side'],
];
const atelierViewEdges = [
  [0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 6], [4, 6], [5, 6],
];
for (const [, , yaw, pitch] of atelierViewPoints) {
  for (const angle of [yaw, atelierViewYaw(yaw + 180)]) {
    if (atelierDesignViews.some(([, value, height]) => value === angle && height === pitch)) continue;
    const direction = atelierDesignViews.find(([, value, height]) => value === angle && height === 0)?.[0];
    atelierDesignViews.push([direction.replace(' 45°', '') + (pitch > 0 ? '俯视' : '仰视') + ' ' + Math.abs(pitch) + '°', angle, pitch]);
  }
}
const atelierDesignRecipes = {
  'clean': ['清理线稿', '将 @1 整理为清晰细致的黑白线稿。清除纸张底色、阴影、折痕和桌面，使用纯白背景，精确保留轮廓、结构比例、设计细节和原有相机。'],
  'render': ['草图渲染', '沿着 @1 的线稿边界，将草图渲染为一张写实的工业设计产品图。@1 是唯一的造型、视角与构图依据。'],
  'material': ['应用材质', '将附加参考图中的颜色、纹理和表面工艺应用到 @1 的指定部件。保持主体几何、装配关系及其构图。只借用附图的材质特征。'],
  'cmf': ['CMF 四宫格', '生成一个 2×2 的 CMF 评审图。四格保持 @1 的同一设计、尺寸、角度和构图，均衡排列且无遮挡，分别展示四套配色、材质与表面处理组合。用附加参考图作为材质板。'],
  'custom': ['自由修改', '根据修改要求编辑 @1，并保留未指定改动的设计特征。'],
};

const atelierSketchFidelityOptions = {
  strict: ['严格保形', '保留 @1 的完整外轮廓、长宽高比例、相机透视、可见面和画面中的主体位置。逐一对齐原草图的部件边界、尺寸与相对位置，保留原有开口、间隙、接缝和底座轮廓。只改变颜色、材质、表面工艺和光照，禁止增删部件、补造孔位、移动开口、改变倒角或重新设计。画幅不同时，在主体周围留白并保留完整轮廓。'],
  refine: ['轻微润饰', '保留 @1 的主轮廓、整体比例、相机透视、构图和部件布局。可轻微整理草图中过渡不清的边缘和倒角，保留开口、底座等主要结构和原有部件数量。'],
};

function atelierModifyRecipe(recipe) {
  if (recipe === 'color') return 'render';
  return Object.hasOwn(atelierDesignRecipes, recipe) ? recipe : 'clean';
}

function atelierSketchFidelity(value) {
  return Object.hasOwn(atelierSketchFidelityOptions, value) ? value : 'strict';
}

function atelierDesignOutput(source, nodes, count) {
  const columns = count > 4 ? 3 : Math.min(count, 2);
  const step = 442;
  const width = columns * step;
  const height = Math.ceil(count / columns) * step;
  const y = source.y;
  let x = source.x + source.width + 80;
  const neighbors = nodes.filter((node) => node.y < y + height && node.y + node.height > y)
    .sort((left, right) => left.x - right.x);
  for (const node of neighbors) {
    if (node.x >= x + width) break;
    if (node.x + node.width + 42 > x) x = node.x + node.width + 42;
  }
  return { x, y, columns, step };
}

function atelierDesignTile(layout, index) {
  return {
    x: layout.x + index % layout.columns * layout.step,
    y: layout.y + Math.floor(index / layout.columns) * layout.step,
  };
}

function atelierDesignValue(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function atelierViewYaw(yaw) {
  const angle = ((yaw % 360 + 360) % 360);
  return angle > 180 ? angle - 360 : angle;
}

function AtelierViewDiagram({ state, onChoose, onFlip }) {
  const h = i.jsx;
  const rear = state.viewSide === 'rear';
  const angleFor = (yaw, pitch) => pitch === 90 ? 0 : atelierViewYaw(yaw + (rear ? 180 : 0));
  const choice = ([x, y, yaw, pitch, face]) => {
    const angle = angleFor(yaw, pitch);
    const name = atelierDesignViews.find(([, value, height]) => value === angle && height === pitch)?.[0];
    const selected = state.viewMode !== 'series' && atelierViewYaw(state.yaw || 0) === angle && (state.pitch || 0) === pitch;
    return h('button', {
      className: 'ad-view-pick' + (face ? ' ad-view-face ad-view-face-' + face : ' ad-view-point'),
      type: 'button', title: name, 'aria-label': name, 'aria-pressed': selected,
      style: { left: x + '%', top: y + '%' },
      onClick: () => onChoose(angle, pitch),
      children: h('span', { children: face ? name : '' }),
    }, face || x + ':' + y);
  };
  return h('div', { className: 'ad-view-diagram', 'aria-label': '立方体视图选择', children: [
    h('div', { className: 'ad-view-geometry', children: [
      ...atelierViewEdges.map(([a, b]) => {
        const [x, y] = atelierViewPoints[a];
        const [endX, endY] = atelierViewPoints[b];
        return h('span', {
          className: 'ad-view-edge', 'aria-hidden': true,
          style: {
            left: x + '%', top: y + '%', width: Math.hypot(endX - x, endY - y) + '%',
            transform: 'rotate(' + Math.atan2(endY - y, endX - x) + 'rad)',
          },
        }, a + ':' + b);
      }),
      ...atelierViewFaces.map(choice),
      ...atelierViewPoints.map(choice),
    ] }, 'geometry'),
    h('button', {
      className: 'ad-small ad-view-flip', type: 'button', 'aria-pressed': rear,
      onClick: onFlip, title: '翻转示意图以查看另一侧的方位',
      children: [h(AtelierOrbitIcon, { size: 13, 'aria-hidden': true }, 'icon'), rear ? '看正面' : '看背面'],
    }, 'flip'),
  ] });
}

function atelierViewHeading(yaw, pitch) {
  if (pitch >= 80) return '顶部俯视';
  const sectors = ['正面', '右前', '右侧', '右后', '背面', '左后', '左侧', '左前'];
  const sector = sectors[((Math.round(yaw / 45) % 8) + 8) % 8];
  return sector + (pitch >= 12 ? ' · 俯视' : pitch <= -12 ? ' · 仰视' : ' · 平视');
}

function atelierViewReferenceKey(refs) {
  if (!refs.length) return '';
  let hash = 2166136261;
  for (const ref of refs) {
    const value = [ref.sourceNode?.id, ref.refAssetId, ref.imgSrc].join('|');
    for (let index = 0; index < value.length; index++) {
      hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
    }
  }
  return refs.length + ':' + (hash >>> 0).toString(36);
}

function atelierViewPreview(history, node, referenceKey, angles) {
  const view = node.settings.atelierViewPreview;
  if (!referenceKey || view?.referenceKey !== referenceKey || view.yaw !== atelierViewYaw(angles.yaw) || view.pitch !== angles.pitch) return null;
  return history.find((item) => item.sourceNodeId === node.id && item.targetPreviewId === view.previewId &&
    item.type === 'image' && item.status === 'completed' && (item._assetId || item.thumbnailUrl || item.url)) || null;
}

function AtelierOrbitResult({ image, isDark }) {
  const h = i.jsx;
  const [ready, setReady] = r.useState(false);
  return h('div', {
    className: 'ad-orbit-image-plane ad-orbit-output' + (ready ? ' ad-orbit-output-ready' : ''),
    'aria-hidden': !ready,
    onLoadCapture: (event) => {
      if (event.target instanceof HTMLImageElement && event.target.naturalWidth > 0) setReady(true);
    },
    onErrorCapture: () => setReady(false),
    children: [
      h(AtelierReferenceThumb, { ...image, mediaType: 'image', isDark, className: 'ad-orbit-image' }, 'result'),
      ready ? h('span', { className: 'ad-orbit-image-state', children: '当前角度生成图' }, 'state') : null,
    ],
  });
}

function AtelierViewOrbit({ node, nodes, yaw, pitch, refs, thumbs, history, referenceKey, isDark, onChange }) {
  const h = i.jsx;
  const gesture = r.useRef(null);
  const [preview, setPreview] = r.useState(null);
  const angles = preview || { yaw, pitch };
  const source = refs[0];
  const result = atelierViewPreview(history, node, referenceKey, angles);
  const normalize = (axis, value) => axis === 'yaw'
    ? atelierViewYaw(Math.round(value))
    : Math.round(atelierDesignValue(value, -35, 90));
  const format = (angle) => (angle > 0 ? '+' : '') + angle + '°';

  function pointerAngles(event) {
    const active = gesture.current;
    const { rect, target, start, initial } = active;
    if (target === 'image') {
      return {
        yaw: normalize('yaw', initial.yaw + (event.clientX - start.x) * 180 / rect.width),
        pitch: normalize('pitch', initial.pitch - (event.clientY - start.y) * 125 / rect.height),
      };
    }
    if (target === 'yaw') {
      const fraction = atelierDesignValue((event.clientX - rect.left) / rect.width, 0, 1);
      return { ...initial, yaw: Math.round(-180 + 360 * fraction) };
    }
    const fraction = atelierDesignValue((event.clientY - rect.top) / rect.height, 0, 1);
    return { ...initial, pitch: normalize('pitch', 90 - 125 * fraction) };
  }

  function endGesture(event, commit) {
    const active = gesture.current;
    if (active?.id !== event.pointerId) return;
    const next = commit ? pointerAngles(event) : null;
    gesture.current = null;
    setPreview(null);
    if (next && (next.yaw !== yaw || next.pitch !== pitch)) onChange(next);
  }

  function pointerHandlers(target) {
    return {
      onPointerDown: (event) => {
        if (event.button !== 0 || gesture.current) return;
        event.preventDefault();
        event.stopPropagation();
        const element = event.currentTarget;
        element.focus({ preventScroll: true });
        element.setPointerCapture(event.pointerId);
        gesture.current = {
          id: event.pointerId, target, rect: element.getBoundingClientRect(),
          start: { x: event.clientX, y: event.clientY }, initial: { yaw, pitch },
        };
        setPreview(pointerAngles(event));
      },
      onPointerMove: (event) => {
        if (gesture.current?.id === event.pointerId) setPreview(pointerAngles(event));
      },
      onPointerUp: (event) => endGesture(event, true),
      onLostPointerCapture: (event) => endGesture(event, false),
      onPointerCancel: (event) => endGesture(event, false),
      onMouseDown: (event) => event.stopPropagation(),
    };
  }

  function step(axis, delta) {
    onChange({ [axis]: normalize(axis, angles[axis] + delta) });
  }

  function keyboard(event, target) {
    const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (direction === undefined) return;
    const axis = target === 'image' ? event.key === 'ArrowUp' || event.key === 'ArrowDown' ? 'pitch' : 'yaw' : target;
    event.preventDefault();
    event.stopPropagation();
    step(axis, direction * (event.shiftKey ? 15 : 5));
  }

  function rail(axis) {
    const horizontal = axis === 'yaw';
    const label = horizontal ? '水平旋转' : '垂直倾斜';
    const min = horizontal ? -180 : -35;
    const max = horizontal ? 180 : 90;
    const angle = angles[axis];
    const percent = ((horizontal ? angle - min : max - angle) / (max - min)) * 100;
    const endButton = (increase) => {
      const direction = horizontal ? increase ? '右' : '左' : increase ? '上' : '下';
      return h('button', {
        type: 'button', className: 'ad-orbit-step', title: '向' + direction + '调整 15°',
        'aria-label': label + '向' + direction + '调整 15°',
        onClick: () => step(axis, increase ? 15 : -15),
        children: h('span', { className: 'ad-orbit-arrow ad-orbit-arrow-' + direction, 'aria-hidden': true }),
      }, direction);
    };
    return h('div', { className: 'ad-orbit-rail ad-orbit-rail-' + axis, children: [
      endButton(!horizontal),
      h('div', {
        className: 'ad-orbit-track ad-interactive', role: 'slider', tabIndex: 0, 'aria-label': label,
        'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': angle, 'aria-valuetext': format(angle),
        'aria-orientation': horizontal ? 'horizontal' : 'vertical',
        ...pointerHandlers(axis), onKeyDown: (event) => keyboard(event, axis),
        children: [
          h('span', { className: 'ad-orbit-zero', 'aria-hidden': true }, 'zero'),
          h('span', { className: 'ad-orbit-marker', 'aria-hidden': true,
            style: { [horizontal ? 'left' : 'top']: percent + '%' } }, 'marker'),
        ],
      }, 'track'),
      h('span', { className: 'ad-orbit-degrees', 'aria-hidden': true, children: format(angle) }, 'angle'),
      endButton(horizontal),
    ] }, axis);
  }

  const original = source ? {
    rawUrl: source.imgSrc,
    displaySrc: thumbs[source.referenceThumbSrc] || source.referenceThumbSrc,
    sourceNode: source.sourceNode, isLoading: source.isResolvingLocalRef,
    blobRecoveryAssetIds: source.refAssetId ? [source.refAssetId] : undefined,
    alt: '产品参考原图',
  } : null;
  const outputNode = result ? nodes.find((item) => item.id === result.targetPreviewId) : undefined;
  const outputAsset = result?._assetId || outputNode?._contentAssetId;
  const outputUrl = result?.url || result?.thumbnailUrl || outputNode?.content || (outputAsset ? 'local-asset://' + outputAsset : '');
  const outputImage = result ? {
    rawUrl: outputUrl,
    displaySrc: result.thumbnailUrl || result._ossThumbnailUrl || outputNode?.content || outputUrl,
    sourceNode: outputNode,
    blobRecoveryAssetIds: outputAsset ? [outputAsset] : undefined,
    alt: '当前目标角度的生成图',
  } : null;
  const resultKey = result ? [result.id, outputAsset, outputUrl].join('|') : '';
  // Bound the projection to the visible image plane. The compass represents the full camera angle.
  const imageTilt = {
    transform: 'perspective(660px) rotateY(' + (-Math.sin(angles.yaw * Math.PI / 180) * 31) + 'deg) rotateX(' +
      atelierDesignValue(angles.pitch * 0.33, -20, 20) + 'deg) scale(' + (angles.yaw || angles.pitch ? 0.94 : 1) + ')',
  };

  return h('div', { className: 'ad-orbit-controls', children: [
    h('div', { className: 'ad-orbit-header', children: [
      h('span', { children: '目标视角' }, 'label'),
      h('output', { className: 'ad-orbit-heading', children: atelierViewHeading(angles.yaw, angles.pitch) }, 'value'),
    ] }, 'heading'),
    h('div', { className: 'ad-orbit-grid', children: [
      h('div', {
        className: 'ad-orbit-stage ad-interactive', tabIndex: 0, role: 'group',
        'aria-label': '产品预览。横向拖动旋转，纵向拖动倾斜',
        ...pointerHandlers('image'), onKeyDown: (event) => keyboard(event, 'image'),
        onDoubleClick: (event) => event.stopPropagation(),
        children: [
          original ? h('div', {
            className: 'ad-orbit-image-plane ad-orbit-original', style: imageTilt,
            children: h(AtelierReferenceThumb, {
              ...original, mediaType: 'image', isDark, className: 'ad-orbit-image',
            }, source.imgSrc),
          }, 'original') : h('div', {
            className: 'ad-orbit-empty',
            children: [h(AtelierViewIcon, { size: 22 }, 'icon'), '从左侧连入产品图'],
          }, 'empty'),
          original ? h('span', { className: 'ad-orbit-image-state ad-orbit-original-state', children: '原图 · 透视示意' }, 'state') : null,
          outputImage ? h(AtelierOrbitResult, { image: outputImage, isDark }, resultKey) : null,
          h('div', { className: 'ad-orbit-gizmo', 'aria-hidden': true, children: h('div', {
            className: 'ad-orbit-cube',
            style: { transform: 'rotateX(' + (-angles.pitch) + 'deg) rotateY(' + (-angles.yaw) + 'deg)' },
            children: [
              ['front', '前'], ['back', '后'], ['left', '左'], ['right', '右'], ['top', '上'], ['bottom', '下'],
            ].map(([side, label]) => h('span', { className: 'ad-orbit-cube-' + side, children: label }, side)),
          }) }, 'gizmo'),
        ],
      }, 'preview'),
      rail('pitch'),
      rail('yaw'),
      h('button', {
        type: 'button', className: 'ad-orbit-reset', 'aria-label': '复位相机角度', title: '复位相机角度',
        onClick: () => onChange({ yaw: 0, pitch: 0 }),
        children: h(AtelierOrbitIcon, { size: 15, 'aria-hidden': true }),
      }, 'reset'),
    ] }, 'grid'),
  ] });
}

function atelierDesignDirection(x, y) {
  const geometry = x < -18 ? '几何' : x > 18 ? '有机' : '原型';
  const detail = y < -18 ? '简洁' : y > 18 ? '复杂' : '适中';
  return geometry + ' · ' + detail;
}

function atelierDesignPrompt(state, notes, refs) {
  const hold = notes.trim();
  if (state.kind === 'modify' && atelierModifyRecipe(state.recipe) === 'render') {
    const [, constraints] = atelierSketchFidelityOptions[atelierSketchFidelity(state.sketchFidelity)];
    return [
      atelierDesignRecipes.render[1],
      refs > 1 ? '按节点缩略图的顺序使用参考图。@1 决定结构；其余参考图只提供配色、材质、纹理和表面工艺，禁止借用它们的结构、部件、标识、视角或构图。' : '',
      hold ? '渲染补充要求：' + hold : '',
      '优先遵守以下保形要求：' + constraints,
      '出图前对照 @1 的外轮廓、关键构件和位置。输出单张完整产品图。',
    ].filter(Boolean).join('\n');
  }
  let prompt;
  if (state.kind === 'variation' && state.mode !== 'color') {
    const x = atelierDesignValue(state.x, -100, 100);
    const y = atelierDesignValue(state.y, -100, 100);
    const shape = x < -18 ? '采用平面、直线、规整轮廓与切角' : x > 18 ? '采用连续曲面、圆润轮廓和柔和过渡' : '沿用参考图的形体语言';
    const detail = y < -18 ? '减少分割、接缝和装饰，突出整体体块' : y > 18 ? '增加具有结构逻辑的层次、细节与表面转折' : '维持相近的细节密度';
    prompt = '基于 @1 生成同一产品系列的独立造型方案。' + shape + '，' + detail +
      '。造型方向强度 ' + Math.abs(x) + '%，细节变化强度 ' + Math.abs(y) +
      '%。保留产品类型、主要功能、主材、基础配色、相机与背景，输出一款完整产品。';
  } else if (state.kind === 'variation') {
    prompt = '为 @1 生成一款配色方案。严格保持形状、比例、部件位置、材质质感、反射、相机视角与背景，按轮廓边界重新分配色板中的颜色，区分主色、辅色和点缀色。只输出产品图。';
  } else if (state.kind === 'view') {
    prompt = '围绕 @1 中的主体重新摆放相机并生成一张完整视图。保留产品身份、比例、结构、部件布局、材质、色彩、标识与影棚风格。依据可见结构推断遮挡面，为未观察到的部件保持与原设计一致的设计语言。';
  } else {
    prompt = atelierDesignRecipes[atelierModifyRecipe(state.recipe)][1];
  }
  const referenceGuide = refs > 1 ? '输入按 @1 到 @' + refs + ' 编号，@1 是设计主体，其余图片按要求提供参考。' : '';
  return [prompt, referenceGuide, hold ? '具体要求：' + hold : ''].filter(Boolean).join('\n');
}

function atelierDesignPalette(state) {
  const fallback = atelierDesignPalettes[state.palette] || atelierDesignPalettes['海岸对比'];
  const colors = Array.isArray(state.colors) ? state.colors.filter((color) => /^#[\da-f]{6}$/i.test(color)) : [];
  return colors.length >= 2 ? colors.slice(0, 5) : fallback;
}

function atelierDesignOption(prompt, state, index, total) {
  if (!state) return prompt;
  if (state.kind === 'variation' && state.mode === 'color') {
    const colors = atelierDesignPalette(state);
    const ordered = colors.map((_, offset) => colors[(index + offset) % colors.length]);
    const balance = index >= colors.length ? '扩大辅色的覆盖面积，保持主色具有识别度。' : '';
    return prompt + '\n色板 ' + ordered.join(' / ') + '。主色 ' + ordered[0] + '，辅色 ' + ordered[1] + '。' + balance;
  }
  if (state.kind === 'view') {
    const yaw = atelierDesignValue(state.yaw, -180, 180);
    const pitch = atelierDesignValue(state.pitch, -35, 90);
    const angles = [[0, 0], [90, 0], [180, 0], [-90, 0]];
    const [azimuth, elevation] = state.viewMode === 'series' ? angles[index % angles.length] : [yaw, pitch];
    const named = atelierDesignViews.find(([, x, y]) => x === azimuth && y === elevation);
    return prompt + '\n相机目标：' + (named ? named[0] + '，' : '') + '方位 ' + azimuth + '°，仰角 ' + elevation +
      '°。产品正前方定义为 0°，正方位向产品右侧旋转，正仰角表示从上向下看。';
  }
  if (state.kind === 'variation' && total > 1) {
    const choices = ['主体轮廓', '侧壁与转角', '上部与底部的转折', '主要分件与表面层次'];
    return prompt + '\n本方案优先探索' + choices[index % choices.length] + '。';
  }
  return prompt;
}

function atelierDesignReadPalette(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, 48, 48);
  const pixels = context.getImageData(0, 0, 48, 48).data;
  const samples = new Map();
  for (let index = 0; index < pixels.length; index += 4) {
    const rgb = [...pixels.slice(index, index + 3)];
    if (pixels[index + 3] < 180 || Math.min(...rgb) > 228) continue;
    const key = rgb.map((channel) => Math.round(channel / 48)).join(',');
    const bin = samples.get(key) || { sum: [0, 0, 0], count: 0 };
    rgb.forEach((channel, position) => { bin.sum[position] += channel; });
    bin.count++;
    samples.set(key, bin);
  }
  const colors = [];
  for (const bin of [...samples.values()].sort((left, right) => right.count - left.count)) {
    const rgb = bin.sum.map((channel) => Math.round(channel / bin.count));
    if (colors.some((sample) => Math.hypot(...rgb.map((channel, position) => channel - sample[position])) < 55)) continue;
    colors.push(rgb);
    if (colors.length === 5) break;
  }
  if (!colors.length) throw new Error('无法从参考图读取有效色彩');
  if (colors.length === 1) colors.push(colors[0].map((channel) => Math.round((255 + channel) / 2)));
  return colors.map((rgb) => '#' + rgb.map((channel) => channel.toString(16).padStart(2, '0')).join(''));
}

function AtelierDesignReferenceStrip({ refs, thumbs, firstRef, isDark, onReference, onReorder, busy }) {
  const h = i.jsx;
  const drag = r.useRef(null);
  const suppressClick = r.useRef(false);
  const [preview, setPreview] = r.useState(null);
  const sortable = !!onReorder && !busy && refs.length > 1;

  function targetIndex(event, gesture) {
    const bounds = gesture.strip.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top - 8 || event.clientY > bounds.bottom + 8) return null;
    const offset = event.clientX - bounds.left + gesture.strip.scrollLeft * gesture.scale;
    const index = gesture.centers.findIndex((center, index) =>
      index === gesture.centers.length - 1 || offset < (center + gesture.centers[index + 1]) / 2);
    return index < 0 ? null : index;
  }

  function finish(event, commit) {
    const gesture = drag.current;
    if (gesture?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!gesture.moving) return;
    setPreview(null);
    if (commit && sortable && refs === gesture.refs) {
      const next = targetIndex(event, gesture);
      if (next !== null && next !== gesture.index) onReorder(gesture.index, next);
    }
  }

  const thumbnail = (ref, alt) => h(AtelierReferenceThumb, {
    rawUrl: ref.imgSrc, displaySrc: thumbs[ref.referenceThumbSrc] || ref.referenceThumbSrc,
    isDark, isLoading: ref.isResolvingLocalRef, mediaType: ref.mediaType, sourceNode: ref.sourceNode,
    alt, blobRecoveryAssetIds: ref.refAssetId ? [ref.refAssetId] : undefined,
  }, 'image');
  const sorting = sortable && preview?.refs === refs ? preview : null;
  const target = sorting ? sorting.to ?? sorting.from : null;
  const ghost = sorting ? _s.createPortal(h('div', {
    className: 'ad-ref-sort-ghost',
    'aria-hidden': true,
    style: {
      width: sorting.width, height: sorting.height,
      transform: 'translate3d(' + sorting.x + 'px,' + sorting.y + 'px,0) scale(1.08)',
    },
    children: [thumbnail(refs[sorting.from], ''), h('span', { children: '@' + (target + 1) }, 'index')],
  }), document.body) : null;

  return refs.length ? h('div', {
    className: 'ad-refs' + (sortable ? ' ad-ref-sortable' : ''),
    'aria-label': '参考图',
    'data-sorting': sorting ? 'true' : undefined,
    children: [...refs.map((ref, index) => {
      let position = index;
      const source = sorting && index === sorting.from;
      if (source) position = target;
      else if (sorting && sorting.from < index && index <= target) position--;
      else if (sorting && target <= index && index < sorting.from) position++;
      return h('button', {
        type: 'button',
        title: '引用图片 @' + (index + 1) + (sortable ? ' · 拖动排序' : ''),
        ref: index === 0 ? firstRef : undefined,
        'data-atelier-ref-index': index,
        'data-sort-slot': source ? '@' + (position + 1) : undefined,
        style: position === index ? undefined : { transform: 'translateX(' + (sorting.positions[position] - sorting.positions[index]) + 'px)' },
        onClick: (event) => {
          event.stopPropagation();
          if (!suppressClick.current || event.detail === 0) onReference(index);
          suppressClick.current = false;
        },
        onDragStart: (event) => event.preventDefault(),
        onPointerDown: (event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.stopPropagation();
          suppressClick.current = false;
          if (!sortable) return;
          const button = event.currentTarget;
          const strip = button.parentElement;
          const bounds = strip.getBoundingClientRect();
          const rect = button.getBoundingClientRect();
          if (!button.offsetWidth || !rect.width) return;
          const scale = rect.width / button.offsetWidth;
          const slots = [...strip.querySelectorAll('[data-atelier-ref-index]')];
          const positions = slots.map(slot => slot.offsetLeft);
          const centers = slots.map(slot => {
            const slotRect = slot.getBoundingClientRect();
            return slotRect.left + slotRect.width / 2 - bounds.left + strip.scrollLeft * scale;
          });
          button.setPointerCapture(event.pointerId);
          drag.current = {
            refs, index, strip, scale, positions, centers, pointerId: event.pointerId,
            x: event.clientX, y: event.clientY, width: rect.width, height: rect.height,
            grabX: event.clientX - rect.left, grabY: event.clientY - rect.top, moving: false,
          };
        },
        onPointerMove: (event) => {
          const gesture = drag.current;
          if (gesture?.pointerId !== event.pointerId) return;
          event.stopPropagation();
          if (!gesture.moving && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 5) return;
          gesture.moving = true;
          suppressClick.current = true;
          setPreview({
            refs: gesture.refs, from: gesture.index, to: targetIndex(event, gesture), positions: gesture.positions,
            x: event.clientX - gesture.grabX, y: event.clientY - gesture.grabY, width: gesture.width, height: gesture.height,
          });
        },
        onPointerUp: (event) => {
          if (drag.current?.pointerId !== event.pointerId) return;
          event.stopPropagation();
          finish(event, true);
        },
        onPointerCancel: (event) => finish(event, false),
        onLostPointerCapture: (event) => finish(event, false),
        children: [thumbnail(ref, '参考图 ' + (index + 1)), h('span', { children: '@' + (position + 1) }, 'index')],
      }, ref.imgSrc + index);
    }), ghost],
  }) : h('p', { className: 'ad-empty', children: '从左侧连入参考图' });
}

function AtelierDesignPanel({ node, nodes, refs, thumbs, history, models = [], currentModel, currentModelConfig, activeDropdown, setActiveDropdown, selectedChannel, onSelectChannel, showHaiyiChannel, isModelHiddenInList, onSelectModel, isDark, updateNode, run, busy, error }) {
  const h = i.jsx;
  const modelButtonRef = r.useRef(null);
  const state = node.settings.atelierDesign;
  const isFreeView = state.kind === 'view' && state.viewMode === 'free';
  const referenceKey = r.useMemo(() => state.kind === 'view' ? atelierViewReferenceKey(refs) : '', [state.kind, refs]);
  const latest = r.useRef(node);
  latest.current = node;
  const launchLock = r.useRef(false);
  const firstRef = r.useRef(null);
  const notesRef = r.useRef(null);
  const activeDrag = r.useRef(null);
  const [dragPoint, setDragPoint] = r.useState(null);
  const [message, setMessage] = r.useState('');
  const [extracting, setExtracting] = r.useState(false);
  r.useEffect(() => {
    if (document.getElementById('atelier-design-css')) return;
    const style = document.createElement('style');
    style.id = 'atelier-design-css';
    style.textContent = atelierDesignCss;
    document.head.append(style);
  }, []);
  r.useEffect(() => {
    if (!busy) launchLock.current = false;
  }, [busy]);

  function updateSettings(settings) {
    const current = latest.current;
    const merged = { ...current.settings, ...settings };
    latest.current = { ...current, settings: merged };
    updateNode(current.id, { settings: merged });
    setMessage('');
  }
  function updateDesign(fields, settings = {}) {
    updateSettings({ ...settings, atelierDesign: { ...latest.current.settings.atelierDesign, ...fields } });
  }

  const select = (label, value, options, onChange) => h('label', {
    className: 'ad-field',
    children: [h('span', { children: label }, 'label'), h('select', {
      value, onChange: (event) => onChange(event.target.value), 'aria-label': label,
      children: options.map(([key, text]) => h('option', { value: key, children: text }, key)),
    }, 'input')],
  });
  const buttons = (label, value, options, onChange) => h('div', {
    className: 'ad-segment', 'aria-label': label,
    children: options.map(([key, text]) => h('button', {
      type: 'button', 'aria-pressed': key === value, onClick: () => onChange(key), children: text,
    }, key)),
  });

  function point(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.round(atelierDesignValue((event.clientX - rect.left) / rect.width * 200 - 100, -100, 100)),
      y: Math.round(atelierDesignValue(100 - (event.clientY - rect.top) / rect.height * 200, -100, 100)),
    };
  }
  function endDrag(event, commit) {
    if (activeDrag.current !== event.pointerId) return;
    activeDrag.current = null;
    setDragPoint(null);
    if (commit) updateDesign(point(event));
  }
  function adjustPoint(event) {
    const key = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!key) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? 20 : 5;
    updateDesign({
      x: atelierDesignValue((state.x || 0) + key[0] * step, -100, 100),
      y: atelierDesignValue((state.y || 0) + key[1] * step, -100, 100),
    });
  }
  function addReference(index) {
    const input = notesRef.current;
    if (!input) return;
    const position = input.selectionStart;
    input.setRangeText('@' + (index + 1), position, input.selectionEnd, 'end');
    updateDesign({ notes: input.value });
    input.focus();
  }
  async function extractPalette() {
    const source = firstRef.current?.querySelector('img');
    if (!source || !source.complete || !source.naturalWidth) {
      setMessage('请先连接一张已加载的参考图。');
      return;
    }
    setExtracting(true);
    try {
      const sameOrigin = /^(blob:|data:)/.test(source.src) || new URL(source.src).origin === window.location.origin;
      const image = sameOrigin ? source : new Image();
      if (!sameOrigin) {
        image.crossOrigin = 'anonymous';
        image.src = source.src;
        await image.decode();
      }
      updateDesign({ palette: '自定义', colors: atelierDesignReadPalette(image) });
    } catch {
      setMessage('无法从此参考图取色。导入本地图片后可以再次取色。');
    } finally {
      setExtracting(false);
    }
  }
  function generate() {
    if (busy || launchLock.current) return;
    if (!refs.length) {
      setMessage('请从原图或草图节点连入参考图。');
      return;
    }
    const current = latest.current.settings.atelierDesign;
    const notes = current.notes || '';
    if (current.kind === 'modify' && current.recipe === 'custom' && !notes.trim()) {
      setMessage('请输入修改要求。');
      return;
    }
    if (current.kind === 'modify' && ['material', 'cmf'].includes(current.recipe) && refs.length < 2) {
      setMessage('请再连入至少一张材质参考图。');
      return;
    }
    if ([...notes.matchAll(/@(\d+)/g)].some(([, number]) => Number(number) < 1 || Number(number) > refs.length)) {
      setMessage('修改要求里引用了尚未连接的图片。');
      return;
    }
    setMessage('');
    launchLock.current = true;
    window.setTimeout(() => { launchLock.current = false; }, 600);
    const camera = current.kind === 'view' ? {
      referenceKey,
      yaw: current.viewMode === 'series' ? 0 : atelierViewYaw(current.yaw || 0),
      pitch: current.viewMode === 'series' ? 0 : current.pitch || 0,
    } : undefined;
    run(atelierDesignPrompt(current, notes, refs.length), camera);
  }

  function reorderReferences(from, to) {
    const inputImageOrder = refs.map(ref => ref.imgSrc);
    const [moved] = inputImageOrder.splice(from, 1);
    inputImageOrder.splice(to, 0, moved);
    updateSettings({ inputImageOrder });
  }

  const referenceStrip = h(AtelierDesignReferenceStrip, {
    refs, thumbs, firstRef, isDark, onReference: addReference, onReorder: reorderReferences, busy,
  }, 'references');

  const xy = dragPoint || { x: state.x || 0, y: state.y || 0 };
  const form = h('div', { className: 'ad-controls', children: [
    h('div', { className: 'ad-form-heading', children: [
      h('output', { children: atelierDesignDirection(xy.x, xy.y) }, 'coordinates'),
      h('button', { type: 'button', className: 'ad-small', onClick: () => updateDesign({ x: 0, y: 0 }), children: '归中' }, 'reset'),
    ] }, 'heading'),
    h('div', { className: 'ad-xy ad-interactive', tabIndex: 0, role: 'group',
      'aria-label': '造型控制板，左右方向控制几何和有机，上下方向控制复杂度',
      onPointerDown: (event) => {
        if (event.button !== 0 || activeDrag.current !== null) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        activeDrag.current = event.pointerId;
        setDragPoint(point(event));
      },
      onPointerMove: (event) => { if (activeDrag.current === event.pointerId) setDragPoint(point(event)); },
      onPointerUp: (event) => endDrag(event, true), onPointerCancel: (event) => endDrag(event, false),
      onLostPointerCapture: (event) => endDrag(event, false), onKeyDown: adjustPoint,
      onMouseDown: (event) => event.stopPropagation(),
      children: [
        ...['几何', '有机', '复杂', '简单'].map((label, index) => h('span', { className: 'ad-axis ad-axis-' + index, children: label }, label)),
        h('span', { className: 'ad-knob', style: { left: (xy.x / 2 + 50) + '%', top: (50 - xy.y / 2) + '%' } }, 'knob'),
      ],
    }, 'xy'),
    select('造型预设', atelierDesignFormPresets.find(([, x, y]) => x === xy.x && y === xy.y)?.[0] || '', [
      ['', '自定义'], ...atelierDesignFormPresets.map(([label]) => [label, label]),
    ], (label) => {
      const preset = atelierDesignFormPresets.find(([name]) => name === label);
      if (preset) updateDesign({ x: preset[1], y: preset[2] });
    }),
  ] });

  const colors = atelierDesignPalette(state);
  const color = h('div', { className: 'ad-controls', children: [
    h('div', { className: 'ad-form-heading', children: [
      h('span', { children: '色板' }, 'label'),
      h('button', { type: 'button', className: 'ad-small', disabled: extracting, onClick: extractPalette, children: extracting ? '取色中' : '从图取色' }, 'extract'),
    ] }, 'heading'),
    h('div', { className: 'ad-swatches', children: colors.map((hex, index) => h('input', {
      type: 'color', value: hex, 'aria-label': '色板颜色 ' + (index + 1), title: hex,
      onChange: (event) => updateDesign({ palette: '自定义', colors: colors.map((value, offset) => offset === index ? event.target.value : value) }),
    }, index)) }, 'swatches'),
    select('配色预设', state.palette || '海岸对比', [
      ...Object.keys(atelierDesignPalettes).map((name) => [name, name]), ['自定义', '自定义'],
    ], (name) => updateDesign({ palette: name, colors: atelierDesignPalettes[name] || colors })),
  ] });

  const yaw = state.yaw || 0;
  const pitch = state.pitch || 0;
  const viewMode = state.viewMode || 'preset';
  function updateViewMode(mode, angles = {}) {
    const batch = mode === 'series' ? 4 : viewMode === 'series' ? 1 : Number(node.settings.batchCount) || 1;
    updateDesign({ ...angles, viewMode: mode }, { batchSize: batch, batchCount: batch });
  }
  const viewChoice = viewMode === 'series'
    ? '四视图'
    : atelierDesignViews.find(([, angle, height]) => angle === atelierViewYaw(yaw) && height === pitch)?.[0] || '';
  const view = h('div', { className: 'ad-controls', children: [
    h('div', { className: 'ad-segment ad-view-tabs', 'aria-label': '视图模式', children:
      [['preset', '预设方位', AtelierViewIcon], ['free', '自由环绕', AtelierOrbitIcon]].map(([mode, label, icon]) =>
        h('button', {
          type: 'button', 'aria-pressed': mode === (viewMode === 'free' ? 'free' : 'preset'),
          onClick: () => { if (mode !== 'preset' || viewMode === 'free') updateViewMode(mode); },
          children: [h(icon, { size: 14, 'aria-hidden': true }, 'icon'), label],
        }, mode)),
    }, 'modes'),
    viewMode === 'free'
      ? h(AtelierViewOrbit, { node, nodes, yaw, pitch, refs, thumbs, history, referenceKey, isDark, onChange: updateDesign }, 'orbit')
      : h(AtelierViewDiagram, {
        state,
        onChoose: (yaw, pitch) => updateViewMode('preset', { yaw, pitch }),
        onFlip: () => updateDesign({ viewSide: state.viewSide === 'rear' ? 'front' : 'rear' }),
      }, 'diagram'),
    viewMode !== 'free' ? select('选择视图', viewChoice, [
      ['', '自定义视图'], ...atelierDesignViews.map(([name]) => [name, name]), ['四视图', '四视图'],
    ], (name) => {
      if (name === '四视图') {
        updateViewMode('series');
        return;
      }
      const preset = atelierDesignViews.find(([label]) => label === name);
      if (preset) {
        const [, yaw, pitch] = preset;
        const points = [...atelierViewPoints, ...atelierViewFaces];
        const visible = points.some(([, , angle, height]) => angle === yaw && height === pitch);
        const opposite = points.some(([, , angle, height]) => atelierViewYaw(angle + 180) === yaw && height === pitch);
        updateViewMode('preset', { yaw, pitch, viewSide: visible === opposite ? state.viewSide : visible ? 'front' : 'rear' });
      }
    }) : null,
    viewMode === 'series' ? h('p', { className: 'ad-empty', children: '正面、右侧、背面、左侧' }, 'series') : null,
  ] });

  const modifyRecipe = atelierModifyRecipe(state.recipe);
  const modify = select('修改方式', modifyRecipe,
    Object.entries(atelierDesignRecipes).map(([id, [label]]) => [id, label]),
    (recipe) => updateDesign({ recipe }));
  const sketchFidelity = state.kind === 'modify' && modifyRecipe === 'render'
    ? select('保形程度', atelierSketchFidelity(state.sketchFidelity),
      Object.entries(atelierSketchFidelityOptions).map(([id, [label]]) => [id, label]),
      (value) => updateDesign({ sketchFidelity: value }))
    : null;
  const modelPicker = h('div', {
    className: 'ad-field ad-model-field ad-interactive',
    children: [
      h('span', { children: '模型' }, 'label'),
      h('div', {
        className: 'ad-model-picker',
        title: models.length ? '选择生成模型' : '当前渠道没有可用的图生图模型，请先在设置中配置',
        children: h(AtelierGenModelPicker, {
          kind: 'image', isDark, isGenNodeToolbarCompact: true,
          usesGptStyleSizeUi: false, genNodeToolbarReservedPx: 0,
          currentModel, currentModelConfig, availableModels: models,
          isModelHiddenInList,
          isModelOptionSelected: (id) => id === currentModel || currentModel === 'nano-banana-hd' && id === 'nano-banana',
          isModelDropdownOpen: activeDropdown?.nodeId === node.id && activeDropdown?.type === 'model',
          modelDropdownButtonRef: modelButtonRef,
          modelDropdownMenuWidth: 288,
          modelDropdownOptionKeys: models.map((model) => model.id),
          selectedChannel, onSelectChannel, showHaiyiChannel,
          onToggle: () => setActiveDropdown(activeDropdown?.nodeId === node.id && activeDropdown?.type === 'model'
            ? null : { nodeId: node.id, type: 'model' }),
          onSelect: (model) => { onSelectModel(model); setMessage(''); },
        }),
      }, 'picker'),
    ],
  });
  const count = String(node.settings.batchCount || 1);
  const resolution = String(node.settings.resolution || '1K');
  const ratio = String(node.settings.ratio || 'auto');
  const standardRatios = ['auto', '1:1', '4:3', '3:4', '4:5', '16:9', '9:16', '3:2', '2:3', '21:9'];
  const dimensions = [...new Set([...standardRatios, ratio])].map((value) => [value, value === 'auto' ? '自动' : value]);
  const resolutions = [...new Set(['1K', '2K', '4K', resolution])].map((value) => [value, value]);
  const notePlaceholder = state.kind === 'modify' ? '例如：把 @2 的软木纹理应用到 @1 的外壳'
    : state.kind === 'view' ? '例如：保留外壳材质和部件细节' : '例如：保留瓶盖、品牌标识和构图';
  const icon = { variation: AtelierVariationIcon, view: AtelierViewIcon, modify: AtelierModifyIcon }[state.kind];
  const generationSettings = [
    h('textarea', {
      ref: notesRef, rows: state.kind === 'modify' ? 4 : 2, 'aria-label': '补充要求',
      value: state.notes || '', placeholder: notePlaceholder,
      onChange: (event) => updateDesign({ notes: event.target.value }),
      onKeyDown: (event) => event.stopPropagation(),
    }, 'notes'),
    modelPicker,
    h('div', { className: 'ad-grid', children: [
      select('比例', ratio, dimensions, (value) => updateSettings({ ratio: value })),
      select('清晰度', resolution, resolutions, (value) => updateSettings({ resolution: value })),
    ] }, 'settings'),
  ];

  return h('div', {
    className: 'ad-panel ' + (isDark ? 'ad-dark' : 'ad-light'),
    'data-atelier-design-node': state.kind,
    children: [
      h('div', { className: 'ad-top', children: [
        icon ? h(icon, { size: 14, strokeWidth: 1.75, 'aria-hidden': true }, 'icon') : null,
        { variation: '造型与色彩', view: '相机角度', modify: '图像编辑' }[state.kind],
      ] }, 'title'),
      h('div', { className: 'ad-scroll', children: [
        isFreeView ? null : referenceStrip,
        state.kind === 'variation' ? buttons('变体模式', state.mode || 'form', [['form', '造型'], ['color', '配色']], (mode) => updateDesign({ mode })) : null,
        state.kind === 'variation' ? state.mode === 'color' ? color : form : state.kind === 'view' ? view : modify,
        sketchFidelity,
        isFreeView ? h('details', {
          className: 'ad-orbit-settings ad-interactive', children: [
            h('summary', { children: '生成设置' }, 'summary'),
            h('div', { className: 'ad-controls', children: [refs.length > 1 ? referenceStrip : null, ...generationSettings] }, 'settings'),
          ],
        }, 'generation') : generationSettings,
      ] }, 'body'),
      h('div', { className: 'ad-footer', children: [
        message || error ? h('div', { className: 'ad-message', role: 'status', children: message || error }, 'message') : null,
        h('div', { className: 'ad-actions', children: [
          select('张数', count, (state.kind === 'view' && viewMode === 'series' ? [4] : [1, 2, 4, 9]).map((number) => [String(number), number + ' 张']),
            (value) => updateSettings({ batchSize: Number(value), batchCount: Number(value) })),
          h('button', { type: 'button', className: 'ad-generate', disabled: !!busy, onClick: generate, children: busy ? '生成中…' : '生成' }, 'generate'),
        ] }, 'actions'),
      ] }, 'footer'),
    ],
  });
}
