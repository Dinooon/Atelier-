import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { constants, brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const v12 = process.argv.includes('--v12');
const fromCurrent = process.argv.includes('--from-current');
const previewRepair = process.argv.includes('--repair-codex-preview');
if (v12 && previewRepair || fromCurrent && !v12) throw new Error('请选择一个构建目标；当前版本升级需同时使用 --v12 --from-current。');
const release = fromCurrent ? {
  source: 'Atelier_V1.2_设计节点版.exe',
  target: '桥豆麻衣酱_Atelier_V1.2_模型选择版.exe',
  sha256: '448471e811ae15e2a1b42facec54a75849078da8b979b0d1e2ffef5b4208dd3f',
} : v12 ? {
  source: '桥豆麻衣酱_Atelier_V1.2.exe',
  target: '桥豆麻衣酱_Atelier_V1.2_设计节点版.exe',
  sha256: '1df915c3659bcbef52ffdeb11b45791a612287c5b5a4e56aa6fde1eaecd9270f',
} : previewRepair ? {
  source: '桥豆麻衣酱_Atelier_V1.1_设计节点版_视角更新.exe',
  target: '桥豆麻衣酱_Atelier_V1.1_设计节点版_预览修复.exe',
  sha256: 'bd9641908d84a5bf805e590b191fc599e4d5483f6cb406e4b080acc0a5b7e3de',
} : {
  source: '桥豆麻衣酱_Atelier_V1.1.exe',
  target: '桥豆麻衣酱_Atelier_V1.1_设计节点版_相机预览.exe',
  sha256: 'e9027ec95001ae4d9f50c2d8d5aa2fa6a1882b3541deb05ec54d473ca06135c1',
};
const source = new URL('../' + release.source, import.meta.url);
const target = new URL('../' + release.target, import.meta.url);
if (!existsSync(source)) throw new Error('缺少构建源 ' + release.source + '，请勿删除或改名。');
const exe = readFileSync(source);
if (createHash('sha256').update(exe).digest('hex') !== release.sha256) {
  throw new Error('源程序版本不匹配，请使用 ' + release.source);
}

const pe = exe.readUInt32LE(0x3c);
const coff = pe + 4;
const optional = coff + 20;
const sectionTable = optional + exe.readUInt16LE(coff + 16);
const sectionCount = exe.readUInt16LE(coff + 2);
const imageBase = Number(exe.readBigUInt64LE(optional + 24));
const sectionAlignment = exe.readUInt32LE(optional + 32);
const fileAlignment = exe.readUInt32LE(optional + 36);
const sections = Array.from({ length: sectionCount }, (_, index) => {
  const header = sectionTable + index * 40;
  return {
    address: exe.readUInt32LE(header + 12),
    virtualSize: exe.readUInt32LE(header + 8),
    length: exe.readUInt32LE(header + 16),
    offset: exe.readUInt32LE(header + 20),
  };
});

function assetRecord(name) {
  const key = Buffer.from('/assets/' + name);
  const keyOffset = exe.indexOf(key);
  const owner = sections.find(({ offset, length }) => keyOffset >= offset && keyOffset < offset + length);
  if (!owner) throw new Error('找不到资源索引 ' + name);
  const pointer = Buffer.alloc(8);
  pointer.writeBigUInt64LE(BigInt(imageBase + owner.address + keyOffset - owner.offset));
  for (let record = exe.indexOf(pointer); record >= 0 && record + 32 <= exe.length; record = exe.indexOf(pointer, record + 1)) {
    if (exe.readBigUInt64LE(record + 8) !== BigInt(key.length)) continue;
    const address = Number(exe.readBigUInt64LE(record + 16)) - imageBase;
    const length = Number(exe.readBigUInt64LE(record + 24));
    const section = sections.find((item) => address >= item.address && address < item.address + item.length);
    if (!section || length < 1 || address + length > section.address + section.length) continue;
    const offset = section.offset + address - section.address;
    try {
      const contents = brotliDecompressSync(exe.subarray(offset, offset + length)).toString('utf8');
      return { record, contents };
    } catch {
      // The filename also occurs outside Tauri's embedded asset table.
    }
  }
  throw new Error('找不到可读取的界面资源 ' + name);
}

function replace(sourceText, anchor, replacement) {
  const start = sourceText.indexOf(anchor);
  if (start < 0 || sourceText.indexOf(anchor, start + anchor.length) >= 0) {
    throw new Error('界面接入位置不唯一 ' + anchor.slice(0, 100));
  }
  return sourceText.slice(0, start) + replacement + sourceText.slice(start + anchor.length);
}

function appendDesignPanel(generation, designIcons, thumbModule, modelPickerModule) {
  const designUI = readFileSync(new URL('design-panel.js', import.meta.url), 'utf8');
  const designStyle = readFileSync(new URL('design-panel.css', import.meta.url), 'utf8');
  generation.contents += '\n' + designIcons + `import {C as AtelierReferenceThumb} from "./${thumbModule}";\n` +
    `import {G as AtelierGenModelPicker} from "./${modelPickerModule}";\n` +
    'const atelierDesignCss = ' + JSON.stringify(designStyle) + ';\n' + designUI;
}

const menuOptions = [
    { type: 'atelier-design-variation', label: '产品变体', description: '拖动控制点探索造型，或用色板探索配色', icon: 'AtelierVariationIcon' },
    { type: 'atelier-design-view', label: '新视图', description: '点选立方体方位，或拖动环绕相机', icon: 'AtelierViewIcon' },
    { type: 'atelier-design-modify', label: '修改', description: '整理草图、渲染产品或应用参考材质', icon: 'AtelierModifyIcon' },
];
const menuCode = menuOptions.map(({ icon, ...option }) => JSON.stringify(option).slice(0, -1) + ',icon:' + icon + '}').join(',');
const menuNames = JSON.stringify(Object.fromEntries(menuOptions.map(({ type, label }) => [type, label])));

function buildDesignAssets(studio) {
  const app = assetRecord('App-P3Dgiyh3.js');
  const core = assetRecord('CoreNodesGroup-BItU1kSo.js');
  const generation = assetRecord('useGenFullOverlayState-kG1Vu5Ad.js');
  const designIcons = 'import {as as AtelierVariationIcon,a6 as AtelierViewIcon,bh as AtelierModifyIcon,b_ as AtelierOrbitIcon} from "./icons-CSR_hpDB.js";\n';
  const menuAnchor = '{type:"gen-image",label:"绘画",description:"使用模型生成或编辑图片",icon:Jf}';
  app.contents = designIcons + replace(app.contents, menuAnchor, menuAnchor + ',' + menuCode);
  app.contents = replace(app.contents, 'case"gen-image":s=m.jsx(Jf,{size:12,strokeWidth:1.75,className:""});break;',
    'case"gen-image":{const Icon={variation:AtelierVariationIcon,view:AtelierViewIcon,modify:AtelierModifyIcon}[e.settings?.atelierDesign?.kind]||Jf;s=m.jsx(Icon,{size:12,strokeWidth:1.75,className:""});break}');
  app.contents = replace(app.contents,
    'zt=Et?vke(Ye,i):Ye,wn=new Set',
    'zt=Et?[...vke(Ye,i).filter(item=>!item.type.startsWith("atelier-design-")),...Ye.filter(item=>item.type.startsWith("atelier-design-"))]:Ye,wn=new Set');
  app.contents = replace(app.contents, 'N_.add("image-wash");',
    'N_.add("image-wash");for(const type of Object.keys(' + menuNames + '))N_.add(type);');
  app.contents = replace(app.contents, 'function MG(e){return e===',
    'function MG(e){if(typeof e==="string"&&e.startsWith("atelier-design-"))return "gen-image";return e===');
  app.contents = replace(app.contents, 'const n=e===b2,r=MG(e),o=jG(r,t);return e===',
    'const n=e===b2,r=MG(e),o=jG(r,t);const label=' + menuNames + '[e];if(label)return{createType:r,name:label,defaultSettings:{...o,compactImageWidget:false,batchCount:1,batchSize:1,atelierDesign:{kind:e.slice(15)}}};return e===');
  app.contents = replace(app.contents, 'if(T){const H=HTe({x:j,y:k},{w:F.width,h:F.height},T);',
    'if(F.settings?.atelierDesign){F.width=330;F.height=536;}if(T){const H=HTe({x:j,y:k},{w:F.width,h:F.height},T);');
  app.contents = replace(app.contents, 'const t=e.target;if(qde(t))return{type:"stop"};',
    'const t=e.target;if(t.closest(".ad-interactive"))return{type:"pass"};if(qde(t))return{type:"stop"};');
  app.contents = replace(app.contents, 'function Jde(e){return e.closest(\'.connector,',
    'function Jde(e){return e.closest(\'.ad-interactive, .connector,');
  core.contents = replace(core.contents, 'case"gen-image":case"gen-video":{const w=p(s);',
    'case"gen-image":case"gen-video":{const w=!s.settings?.atelierDesign&&p(s);');
  studio.contents = replace(studio.contents, 'title:"Atelier 1.1",hideLogo:!0',
    'title:"Atelier 1.1 · 设计节点版 · 相机预览",hideLogo:!0');

  generation.contents = replace(generation.contents,
    'Mp=Bd(Pp);return Rr&&!K?',
    'Mp=Bd(Pp);if(e.type==="gen-image"&&e.settings?.atelierDesign)return i.jsx(AtelierDesignPanel,{node:e,nodes:o,refs:Qs,thumbs:Kr,history:ct,models:x.filter(model=>model.type==="Image"&&!b?.(model.id)),currentModel:C,isDark:h,updateNode:l,run:Ba,busy:bi||er||sn,error:ua?xl:""});return Rr&&!K?');
  generation.contents = replace(generation.contents, 'const Ba=r.useCallback(()=>{',
    'const Ba=r.useCallback((designPrompt,designCamera)=>{');
  generation.contents = replace(generation.contents, 'const O=Hs.current,B=Ps.current,me=O.find(Fe=>Fe.id===e.id)??e,',
    'if(e.settings?.atelierDesign&&typeof designPrompt==="string")k=designPrompt;const O=Hs.current,B=Ps.current,me=O.find(Fe=>Fe.id===e.id)??e,');
  generation.contents = replace(generation.contents, 'const U=r.useCallback(()=>{if(e.type!=="gen-image"&&e.type!=="gen-video")return null;',
    'const U=r.useCallback((designPlacement)=>{if(e.type!=="gen-image"&&e.type!=="gen-video")return null;');
  generation.contents = replace(generation.contents, 'if(P.length>0){const B=e.settings?.selectedPreviewId;',
    'if(!designPlacement&&P.length>0){const B=e.settings?.selectedPreviewId;');
  generation.contents = replace(generation.contents, 'I,void 0,s);V.width=400,V.height=400,',
    'I,void 0,s);if(designPlacement){V.x=designPlacement.x;V.y=designPlacement.y;}V.width=400,V.height=400,');
  generation.contents = replace(generation.contents, 'const E=dy(t.source,l,e),x=fd(',
    'const design=t.designPlacement;const E=design?atelierDesignTile(design,l):dy(t.source,l,e),x=fd(');
  generation.contents = replace(generation.contents, 'c.push({...x,prompt:t.prompt??x.prompt??t.source.prompt,',
    'if(design){delete w.atelierDesign;w.compactImageWidget=true;x.width=400;x.height=400;x.nodeName=t.source.nodeName||"设计";}c.push({...x,prompt:t.prompt??x.prompt??t.source.prompt,');
  generation.contents = replace(generation.contents,
    'const Fe=K?null:U(),qe=me.type==="gen-image"?Ef(we.batchSize??we.batchCount):1,rt=qe>1?vy({source:',
    'const qe=me.type==="gen-image"?Ef(we.batchSize??we.batchCount):1,designPlacement=we.atelierDesign?atelierDesignOutput(me,O,qe):null,Fe=K&&!designPlacement?null:U(designPlacement),rt=qe>1?vy({designPlacement,source:');
  generation.contents = replace(generation.contents, 'const ns={...Ee,isGenerating:!0,progress:0,error:null,',
    'const cameraPreview=we.atelierDesign?.kind==="view"&&designCamera&&Fe?{atelierViewPreview:{...designCamera,previewId:Fe}}:null;if(cameraPreview)l(e.id,{settings:{...Es.current||Ee,selectedPreviewId:Fe,...cameraPreview}});const ns={...Ee,...cameraPreview,isGenerating:!0,progress:0,error:null,');
  generation.contents = replace(generation.contents, 'prompt:k,settings:ns,isGenerating:!0});for(let jt=0;',
    'prompt:atelierDesignOption(k,we.atelierDesign,0,qe),settings:ns,isGenerating:!0});for(let jt=0;');
  generation.contents = replace(generation.contents, 'W({...As,prompt:k,isGenerating:!0,settings:',
    'W({...As,prompt:atelierDesignOption(k,we.atelierDesign,jt+1,qe),isGenerating:!0,settings:');
  appendDesignPanel(generation, designIcons, 'ConnectedReferenceStripMediaThumb-BHEPHvmu.js');
  return [app, core, generation, studio];
}

function buildDesignAssetsV12(studio) {
  const app = assetRecord('App-sGdcAbM1.js');
  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  const generation = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const designIcons = 'import {aB as AtelierVariationIcon,a6 as AtelierViewIcon,bi as AtelierModifyIcon,b$ as AtelierOrbitIcon} from "./icons-BkHPZJ1K.js";\n';
  generation.contents = 'import {bD as AtelierModelSettings,bi as AtelierRememberModel} from "./workspaceResourceSync-m8_Yu0LF.js";\n' + generation.contents;

  const menuAnchor = '{type:"gen-image",label:"绘画",description:"使用模型生成或编辑图片",icon:tm}';
  app.contents = designIcons + `const atelierDesignMenuNames=${menuNames};\n` +
    replace(app.contents, menuAnchor, menuAnchor + ',' + menuCode);
  app.contents = replace(app.contents, 'case"gen-image":s=m.jsx(tm,{size:12,strokeWidth:1.75,className:""});break;',
    'case"gen-image":{const Icon={variation:AtelierVariationIcon,view:AtelierViewIcon,modify:AtelierModifyIcon}[e.settings?.atelierDesign?.kind]||tm;s=m.jsx(Icon,{size:12,strokeWidth:1.75,className:""});break}');
  app.contents = replace(app.contents, 'Ot=Nt?rje(Xe,i):Xe,Cn=new Set',
    'Ot=Nt?[...rje(Xe,i).filter(item=>!Object.hasOwn(atelierDesignMenuNames,item.type)),...Xe.filter(item=>Object.hasOwn(atelierDesignMenuNames,item.type))]:Xe,Cn=new Set');
  app.contents = replace(app.contents, '$_.add("image-wash");',
    '$_.add("image-wash");for(const type of Object.keys(atelierDesignMenuNames))$_.add(type);');
  app.contents = replace(app.contents, 'BMe=jc(new Set(["input-image","text-node","gen-image","preview"]))',
    'BMe=jc(new Set(["input-image","text-node","gen-image","preview",...Object.keys(atelierDesignMenuNames)]))');
  app.contents = replace(app.contents, 'function wG(e){return e===',
    'function wG(e){if(Object.hasOwn(atelierDesignMenuNames,e))return "gen-image";return e===');
  app.contents = replace(app.contents, 'const n=e===eU,r=wG(e),o=vG(r,t);return e===',
    'const n=e===eU,r=wG(e),o=vG(r,t);if(Object.hasOwn(atelierDesignMenuNames,e))return{createType:r,name:atelierDesignMenuNames[e],size:{width:330,height:536},defaultSettings:{...o,compactImageWidget:false,batchCount:1,batchSize:1,atelierDesign:{kind:e.slice(15)}}};return e===');
  app.contents = replace(app.contents, 'function JOe(e,t){return hG(t,e)}',
    'function JOe(e,t){return hG(t,Object.hasOwn(atelierDesignMenuNames,e)?"gen-image":e)}');
  app.contents = replace(app.contents, 'const t=e.target;if(qme(t))return{type:"stop"};',
    'const t=e.target;if(t.closest(".ad-interactive"))return{type:"pass"};if(qme(t))return{type:"stop"};');
  app.contents = replace(app.contents, 'function Jme(e){return e.closest(\'.connector,',
    'function Jme(e){return e.closest(\'.ad-interactive, .connector,');
  core.contents = replace(core.contents, 'case"gen-image":case"gen-video":{const w=g(s);',
    'case"gen-image":case"gen-video":{const w=!s.settings?.atelierDesign&&g(s);');
  studio.contents = replace(studio.contents, 'title:"Atelier 1.2",hideLogo:!0', 'title:"Atelier 1.2 · 设计节点版",hideLogo:!0');

  generation.contents = replace(generation.contents, 'Op=Zd(Ip);return jr&&!q?',
    'Op=Zd(Ip);if(e.type==="gen-image"&&e.settings?.atelierDesign)return i.jsx(AtelierDesignPanel,{node:e,nodes:o,refs:qs,thumbs:Vr,history:lt,models:Lo,currentModel:C,currentModelConfig:Ks,activeDropdown:et,setActiveDropdown:Je,selectedChannel:$o,onSelectChannel:Bo,showHaiyiChannel:Vo,isModelHiddenInList:v,onSelectModel:model=>{l(e.id,{settings:AtelierModelSettings(e.type,js.current,model)}),AtelierRememberModel(e.type,model),Je(null)},isDark:h,updateNode:l,run:$a,busy:Xs||Zr||e.isGenerating||e.settings?.isGenerating,error:e.errorMsg||e.settings?.error||""});return jr&&!q?');
  generation.contents = replace(generation.contents, 'const $a=r.useCallback(()=>{',
    'const $a=r.useCallback((designPrompt,designCamera)=>{');
  generation.contents = replace(generation.contents, 'const O=Fs.current,$=ws.current,me=O.find(Fe=>Fe.id===e.id)??e,',
    'const hasDesignPrompt=!!e.settings?.atelierDesign&&typeof designPrompt==="string";if(hasDesignPrompt)k=designPrompt;const O=Fs.current,$=ws.current,me=O.find(Fe=>Fe.id===e.id)??e,');
  generation.contents = replace(generation.contents, 'await yi(),V&&k.trim()&&k!==P&&(Du(P)||k.trim().length>=Math.min(P.trim().length,8))',
    'await yi(),(hasDesignPrompt||V&&k.trim()&&k!==P&&(Du(P)||k.trim().length>=Math.min(P.trim().length,8)))');
  generation.contents = replace(generation.contents, 'const U=r.useCallback(()=>{if(e.type!=="gen-image"&&e.type!=="gen-video")return null;',
    'const U=r.useCallback((designPlacement)=>{if(e.type!=="gen-image"&&e.type!=="gen-video")return null;');
  generation.contents = replace(generation.contents, 'if(P.length>0){const $=e.settings?.selectedPreviewId;',
    'if(!designPlacement&&P.length>0){const $=e.settings?.selectedPreviewId;');
  generation.contents = replace(generation.contents, 'I,void 0,s);V.width=400,V.height=400,',
    'I,void 0,s);if(designPlacement){V.x=designPlacement.x;V.y=designPlacement.y;}V.width=400,V.height=400,');
  generation.contents = replace(generation.contents, 'const E=Ey(t.source,l,e),w=Sd(',
    'const design=t.designPlacement;const E=design?atelierDesignTile(design,l):Ey(t.source,l,e),w=Sd(');
  generation.contents = replace(generation.contents, 'c.push({...w,prompt:t.prompt??w.prompt??t.source.prompt,',
    'if(design){delete x.atelierDesign;x.compactImageWidget=true;w.width=400;w.height=400;w.nodeName=t.source.nodeName||"设计";}c.push({...w,prompt:t.prompt??w.prompt??t.source.prompt,');
  generation.contents = replace(generation.contents,
    'const Fe=q?null:U(),qe=me.type==="gen-image"?Gf(we.batchSize??we.batchCount):1,tt=qe>1?Uy({source:',
    'const qe=me.type==="gen-image"?Gf(we.batchSize??we.batchCount):1,designPlacement=we.atelierDesign?atelierDesignOutput(me,O,qe):null,Fe=q&&!designPlacement?null:U(designPlacement),tt=qe>1?Uy({designPlacement,source:');
  generation.contents = replace(generation.contents, 'const ts={...Ee,isGenerating:!0,progress:0,error:null,',
    'const cameraPreview=we.atelierDesign?.kind==="view"&&designCamera&&Fe?{atelierViewPreview:{...designCamera,previewId:Fe}}:null;if(cameraPreview)l(e.id,{settings:{...js.current||Ee,selectedPreviewId:Fe,...cameraPreview}});const ts={...Ee,...cameraPreview,isGenerating:!0,progress:0,error:null,');
  generation.contents = replace(generation.contents, 'prompt:k,settings:ts,isGenerating:!0});for(let jt=0;',
    'prompt:atelierDesignOption(k,we.atelierDesign,0,qe),settings:ts,isGenerating:!0});for(let jt=0;');
  generation.contents = replace(generation.contents, 'W({...Ps,prompt:k,isGenerating:!0,settings:',
    'W({...Ps,prompt:atelierDesignOption(k,we.atelierDesign,jt+1,qe),isGenerating:!0,settings:');
  appendDesignPanel(generation, designIcons, 'ConnectedReferenceStripMediaThumb-BfUMvZfc.js', 'GenModelPicker-BpsINC-D.js');
  return [app, core, generation, studio];
}

function upgradeDesignModelSelection(studio) {
  const generation = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const designIcons = 'import {aB as AtelierVariationIcon,a6 as AtelierViewIcon,bi as AtelierModifyIcon,b$ as AtelierOrbitIcon} from "./icons-BkHPZJ1K.js";\n';
  const oldPanel = '\n' + designIcons + 'import {C as AtelierReferenceThumb} from "./ConnectedReferenceStripMediaThumb-BfUMvZfc.js";';
  if (generation.contents.indexOf(oldPanel) < 0 || generation.contents.indexOf(oldPanel) !== generation.contents.lastIndexOf(oldPanel)) {
    throw new Error('当前扩展版的设计面板接入位置不唯一。');
  }
  generation.contents = generation.contents.slice(0, generation.contents.indexOf(oldPanel));
  generation.contents = 'import {bD as AtelierModelSettings,bi as AtelierRememberModel} from "./workspaceResourceSync-m8_Yu0LF.js";\n' + generation.contents;
  generation.contents = replace(generation.contents, 'Op=Zd(Ip);if(e.type==="gen-image"&&e.settings?.atelierDesign)return i.jsx(AtelierDesignPanel,{node:e,nodes:o,refs:qs,thumbs:Vr,history:lt,models:w.filter(model=>model.type==="Image"&&!v?.(model.id)),currentModel:C,isDark:h,updateNode:l,run:$a,busy:Xs||Zr||e.isGenerating||e.settings?.isGenerating,error:e.errorMsg||e.settings?.error||""});return jr&&!q?',
    'Op=Zd(Ip);if(e.type==="gen-image"&&e.settings?.atelierDesign)return i.jsx(AtelierDesignPanel,{node:e,nodes:o,refs:qs,thumbs:Vr,history:lt,models:Lo,currentModel:C,currentModelConfig:Ks,activeDropdown:et,setActiveDropdown:Je,selectedChannel:$o,onSelectChannel:Bo,showHaiyiChannel:Vo,isModelHiddenInList:v,onSelectModel:model=>{l(e.id,{settings:AtelierModelSettings(e.type,js.current,model)}),AtelierRememberModel(e.type,model),Je(null)},isDark:h,updateNode:l,run:$a,busy:Xs||Zr||e.isGenerating||e.settings?.isGenerating,error:e.errorMsg||e.settings?.error||""});return jr&&!q?');
  appendDesignPanel(generation, designIcons, 'ConnectedReferenceStripMediaThumb-BfUMvZfc.js', 'GenModelPicker-BpsINC-D.js');
  studio.contents = replace(studio.contents, 'title:"Atelier 1.2 · 设计节点版",hideLogo:!0', 'title:"Atelier 1.2 · 模型选择版",hideLogo:!0');
  return [generation, studio];
}

const studio = assetRecord(v12 ? 'StudioRoot-avsB3omU.js' : 'StudioRoot-CdxR1i4e.js');
if (previewRepair) {
  studio.contents = replace(studio.contents, 'Atelier 1.1 · 设计节点版 · 视角更新',
    'Atelier 1.1 · 设计节点版 · 预览修复');
}
const designAssets = fromCurrent ? upgradeDesignModelSelection(studio) : v12 ? buildDesignAssetsV12(studio) : previewRepair ? [studio] : buildDesignAssets(studio);

const codexImages = assetRecord(v12 ? 'codexCanvasGeneration-CbVjeGtY.js' : 'codexCanvasGeneration-DnmbvRXq.js');
const codex = fromCurrent ? null : v12 ? {
  entry: 'It', assetStore: 'x', readFile: 'We', normalizeImage: 'R', dataUrl: 'J', apply: 'F', remote: 'q', local: 'Qe', remoteCheck: 'D',
  update: 'const F=d=>{n(e.id,d.nodeUpdates),r(m=>m.map(h=>h.id===l?{...h,...d.historyPatch}:h))}',
} : {
  entry: 'ut', assetStore: 'L', readFile: 'je', normalizeImage: 'x', dataUrl: 'M', apply: 'T', remote: 'W', local: 'Xe', remoteCheck: 'P',
  update: 'const T=d=>{n(e.id,d.nodeUpdates),r(m=>m.map(w=>w.id===l?{...w,...d.historyPatch}:w))}',
};
if (codex) {
const codexEntry = `async function ${codex.entry}(t){`;
codexImages.contents = replace(codexImages.contents, codexEntry, `async function codexPreviewContent(assetId, imagePath, fallback) {
  if (!assetId) return fallback;
  // The preview renderer only keeps inline images under 96 KiB. The asset ID retains the original.
  const maxInlineLength = 96 * 1024;
  try {
    const stored = await ${codex.assetStore}.getAssetBlob(assetId).catch(() => null);
    const image = stored?.size ? stored : await ${codex.readFile}(imagePath);
    if (!image?.size) return fallback;
    const blob = await ${codex.normalizeImage}(image, { fileName: imagePath });
    if (blob.size <= 70 * 1024) return await ${codex.dataUrl}(blob);
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) return fallback;
      const edge = Math.max(bitmap.width, bitmap.height);
      for (const limit of [960, 640, 400, 240, 128]) {
        const scale = Math.min(1, limit / edge);
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const preview = canvas.toDataURL("image/webp", 0.84);
        if (preview.startsWith("data:image/") && preview.length <= maxInlineLength) return preview;
      }
    } finally {
      bitmap.close();
    }
  } catch (error) {
    console.warn("[Codex] 预览缩略图准备失败:", error);
  }
  return fallback;
}
${codexEntry}`);
codexImages.contents = replace(codexImages.contents, 'sourceNodeId:e.id,apiConfig:{modelId:U',
  'sourceNodeId:e.id,targetPreviewId:i._autoCreatedPreviewId,apiConfig:{modelId:U');
codexImages.contents = replace(codexImages.contents, codex.update,
  `const ${codex.apply} = async (result) => {
    const previewId = i._autoCreatedPreviewId;
    const hasPreview = previewId && previewId !== e.id;
    let previewUpdates;
    if (hasPreview) {
      const { content, _contentAssetId } = result.nodeUpdates;
      const display = await codexPreviewContent(_contentAssetId, _.imagePath, content);
      previewUpdates = {
        content: display, _contentAssetId, previewType: "image", isGenerating: false, errorMsg: void 0,
      };
    }
    n(e.id, result.nodeUpdates);
    if (hasPreview) n(previewId, previewUpdates);
    r(items => items.map(item => item.id === l ? { ...item, ...result.historyPatch } : item));
  }`);
const remoteCall = `${codex.apply}(${codex.remote}(`;
codexImages.contents = replace(codexImages.contents, `if(I&&${codex.remoteCheck}){${remoteCall}`, `if(I&&${codex.remoteCheck}){await ${remoteCall}`);
codexImages.contents = replace(codexImages.contents, `${remoteCall}{settings:i,ossPack:{`, `await ${remoteCall}{settings:i,ossPack:{`);
const localCall = `${codex.apply}(${codex.local}({settings:i,bridged:f,`;
codexImages.contents = replace(codexImages.contents, localCall, `await ${localCall}`);
} else if (!codexImages.contents.includes('sourceNodeId:e.id,targetPreviewId:i._autoCreatedPreviewId,apiConfig:{modelId:U') ||
  !codexImages.contents.includes('async function codexPreviewContent(assetId, imagePath, fallback)')) {
  throw new Error('当前扩展版缺少原有的 Codex 预览修复，停止覆盖。');
}

const align = (size, alignment) => Math.ceil(size / alignment) * alignment;
const payload = [...designAssets, codexImages].map((asset) => ({
  ...asset,
  compressed: brotliCompressSync(Buffer.from(asset.contents), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
  }),
}));
const newHeader = sectionTable + sectionCount * 40;
if (newHeader + 40 > exe.readUInt32LE(optional + 60)) {
  throw new Error('程序头部没有足够空间。');
}
const startOffset = align(exe.length, fileAlignment);
const last = sections.at(-1);
const startAddress = align(last.address + Math.max(last.virtualSize, last.length), sectionAlignment);
const payloadLength = payload.reduce((size, asset) => size + asset.compressed.length, 0);
const rawSize = align(payloadLength, fileAlignment);
const updated = Buffer.alloc(startOffset + rawSize);
exe.copy(updated);
updated.fill(0, newHeader, newHeader + 40);
updated.write(previewRepair ? '.preview' : '.design', newHeader, 'ascii');
updated.writeUInt16LE(sectionCount + 1, coff + 2);
updated.writeUInt32LE(payloadLength, newHeader + 8);
updated.writeUInt32LE(startAddress, newHeader + 12);
updated.writeUInt32LE(rawSize, newHeader + 16);
updated.writeUInt32LE(startOffset, newHeader + 20);
updated.writeUInt32LE(0x40000040, newHeader + 36);
updated.writeUInt32LE(exe.readUInt32LE(optional + 8) + rawSize, optional + 8);
updated.writeUInt32LE(align(startAddress + payloadLength, sectionAlignment), optional + 56);
updated.writeUInt32LE(0, optional + 64);

let cursor = 0;
for (const asset of payload) {
  asset.compressed.copy(updated, startOffset + cursor);
  // The resource pointer already has a DIR64 relocation in the source image.
  updated.writeBigUInt64LE(BigInt(imageBase + startAddress + cursor), asset.record + 16);
  updated.writeBigUInt64LE(BigInt(asset.compressed.length), asset.record + 24);
  cursor += asset.compressed.length;
}
writeFileSync(target, updated);
console.log(fileURLToPath(target));
