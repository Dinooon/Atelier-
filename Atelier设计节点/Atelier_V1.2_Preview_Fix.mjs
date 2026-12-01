import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { constants, brotliCompressSync, brotliDecompressSync } from 'node:zlib';

const args = process.argv.slice(2);
const repairDesignDisplay = args[0] === '--design-display';
const editableDesignOutputs = args[0] === '--editable-outputs';
const polishDesignOutputs = args[0] === '--output-polish';
const fastCodexOutput = args[0] === '--fast-codex';
const nativeAnglePanel = args[0] === '--native-angle';
const mergeDesignText = args[0] === '--merge-design-text';
const compactBuild = args[0] === '--compact-build';
const repairFlowChannel = args[0] === '--flow-channel';
const restoreDesignImageNodes = args[0] === '--native-image-outputs';
const fitModifyPanel = args[0] === '--fit-modify-panel';
if (repairDesignDisplay || editableDesignOutputs || polishDesignOutputs || fastCodexOutput || nativeAnglePanel || mergeDesignText || compactBuild || repairFlowChannel || restoreDesignImageNodes || fitModifyPanel) args.shift();
const [input, output, ...extra] = args;
if (!input || extra.length) {
  throw new Error('用法：node Atelier_V1.2_Preview_Fix.mjs [--design-display | --editable-outputs | --output-polish | --fast-codex | --native-angle | --merge-design-text | --compact-build | --flow-channel | --native-image-outputs | --fit-modify-panel] <源程序.exe> [修复版.exe]');
}
const source = resolve(input);
const defaultName = fitModifyPanel ? 'Atelier_V1.2_修改节点布局修复版.exe'
  : restoreDesignImageNodes ? 'Atelier_V1.2_原生图片交互修复版.exe'
  : repairFlowChannel ? 'Atelier_V1.2_Flow渠道修复版.exe'
  : compactBuild ? 'Atelier_V1.2_文本联动精简版.exe'
  : mergeDesignText ? 'Atelier_V1.2_文本联动版.exe'
  : nativeAnglePanel ? 'Atelier_V1.2_原生角度面板版.exe'
  : fastCodexOutput ? 'Atelier_V1.2_Codex快速回传版.exe'
  : polishDesignOutputs ? 'Atelier_V1.2_可编辑输出版2.exe'
  : editableDesignOutputs ? 'Atelier_V1.2_可编辑输出版.exe'
  : repairDesignDisplay ? 'Atelier_V1.2_设计预览修复版5.exe'
  : 'Atelier_V1.2_独立预览版.exe';
const target = output ? resolve(output) : join(dirname(source), defaultName);
if (source.toLowerCase() === target.toLowerCase()) throw new Error('请指定不同的输出文件。');
const exe = readFileSync(source);
const expectedHash = fitModifyPanel ? '66997c9ba72948cacd95522c4099a75d0c21b5004bc0fce08b117bd9ab08416f'
  : restoreDesignImageNodes ? 'dbd8d7720839a37b19b1cf1d8345b9b01440bc37a3b95472d378d7672faf960a'
  : repairFlowChannel ? '9094560a99828abb2049dde520de094280744d6197fed343f7beb5fbe5441f31'
  : compactBuild ? 'f00bd1899875fd19ff218ed30b14d72073848a41844fa9c7934b77f4e16b34fe'
  : mergeDesignText ? '30162421d3ff2cefc9ecd3eaaf2ccece1e10a54a0c9b386d5e1662626ae751fe'
  : nativeAnglePanel ? '4037f0714f93ec96e2b60143e667afb55a116697a6cc4670fc11f52a5a47c652'
  : fastCodexOutput ? 'f147cdacd58ac3eb54fc9984ef522bd52d65a072f1b135ab79ffe6c83a3fbb47'
  : polishDesignOutputs ? '3a7a29841469f02d59dd1558e30d01483dd3288ee4e020660ef9d1b20849a1fc'
  : editableDesignOutputs ? 'ec487b60618b4e2da341f60990b3d3abda3571cf7cfafddb7a84ce1a8e2103e4'
  : repairDesignDisplay ? '6ee284c8910d40029180422d37ea21de0db1822367d862e08e773516253d363d'
  : '1ed8c533a35eb314dbc2cafb2a7e6fbace84323e56d81f034b730f406e595969';
const sourceHash = createHash('sha256').update(exe).digest('hex');
const upgradeDesignDisplay = repairDesignDisplay && sourceHash === 'bb81651af1b3acc9df3bca05d259d8bbd9a22a21dcc28e41ec9ff4f4806508eb';
const repairAllZooms = repairDesignDisplay && sourceHash === '0f44e4be4866e58814717d1e1c3cfe440e238f830cf1582fa5c203907583c97f';
const extendDesignDisplay = repairFlowChannel || mergeDesignText || nativeAnglePanel || fastCodexOutput || polishDesignOutputs || editableDesignOutputs || repairAllZooms || repairDesignDisplay && sourceHash === '2ca87a83ff9e228e7c3deda4762723a8580e71675c0e29a9dffb57806742d02a';
if (sourceHash !== expectedHash && !upgradeDesignDisplay && !(repairDesignDisplay && extendDesignDisplay)) {
  const sourceVersion = fitModifyPanel ? '原生图片交互修复版' : restoreDesignImageNodes ? 'Flow 渠道修复版' : repairFlowChannel ? '文本联动精简版' : compactBuild ? '文本联动版' : mergeDesignText ? '原生角度面板版' : nativeAnglePanel ? 'Codex 快速回传版' : fastCodexOutput ? '可编辑输出版 2' : polishDesignOutputs ? '可编辑输出版'
    : editableDesignOutputs ? '设计预览修复版 5' : repairDesignDisplay ? '独立预览版' : '模型选择版';
  throw new Error(`源程序与已核对的 Atelier 1.2 ${sourceVersion}不匹配。`);
}

const pe = exe.readUInt32LE(0x3c);
const coff = pe + 4;
const optional = coff + 20;
const sectionTable = optional + exe.readUInt16LE(coff + 16);
const sectionCount = exe.readUInt16LE(coff + 2);
const imageBase = exe.readBigUInt64LE(optional + 24);
const sectionAlignment = exe.readUInt32LE(optional + 32);
const fileAlignment = exe.readUInt32LE(optional + 36);
const sections = Array.from({ length: sectionCount }, (_, index) => {
  const header = sectionTable + index * 40;
  return {
    name: exe.toString('ascii', header, header + 8).replace(/\0+$/, ''),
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
  pointer.writeBigUInt64LE(imageBase + BigInt(owner.address + keyOffset - owner.offset));
  for (let record = exe.indexOf(pointer); record >= 0 && record + 32 <= exe.length; record = exe.indexOf(pointer, record + 1)) {
    if (exe.readBigUInt64LE(record + 8) !== BigInt(key.length)) continue;
    const address = Number(exe.readBigUInt64LE(record + 16) - imageBase);
    const length = Number(exe.readBigUInt64LE(record + 24));
    const section = sections.find((item) => address >= item.address && address + length <= item.address + item.length);
    if (!section || length < 1) continue;
    const offset = section.offset + address - section.address;
    try {
      const compressed = exe.subarray(offset, offset + length);
      const contents = brotliDecompressSync(compressed).toString('utf8');
      return { record, contents, compressed };
    } catch {
      // The resource path may also occur outside the embedded asset table.
    }
  }
  throw new Error('找不到可读取的界面资源 ' + name);
}

function replace(asset, before, after) {
  const start = asset.contents.indexOf(before);
  if (start < 0 || asset.contents.indexOf(before, start + before.length) >= 0) {
    throw new Error('找不到唯一的修改位置：' + before.slice(0, 100));
  }
  asset.contents = asset.contents.slice(0, start) + after + asset.contents.slice(start + before.length);
}

function fixIndependentPreviews() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  replace(overlay,
    'const ts={...Ee,...cameraPreview,isGenerating:!0,progress:0,error:null,',
    'const ts={...Ee,...cameraPreview,...designPlacement&&Fe?{selectedPreviewId:Fe}:{},isGenerating:!0,progress:0,error:null,');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app,
    'i=e.settings??{},a=[i.selectedPreviewId,r,i._autoCreatedPreviewId];',
    'i=e.settings??{};if(i.atelierDesign&&r)return s(r)?[r]:[];const a=[i.selectedPreviewId,r,i._autoCreatedPreviewId];');
  replace(app,
    'p=p2e({sourceNode:u.node,connections:t,nodes:e});',
    'p=p2e({sourceNode:u.node,connections:t,nodes:e,initialPreviewId:u.node.settings?.atelierDesign?c.targetPreviewId:void 0});');

  const runner = assetRecord('GenerationRunner-DbbkXEV5.js');
  replace(runner,
    'V=l0({sourceNode:R,connections:a,nodes:W,initialPreviewId:m}),w=W;',
    'V=l0({sourceNode:t.settings?.atelierDesign?t:R,connections:a,nodes:W,initialPreviewId:t.settings?.atelierDesign?t.settings._autoCreatedPreviewId||m:m}),w=W;');
  replace(runner,
    's.settings?.selectedPreviewId,$e=Nt&&Ot.includes(Nt)?Nt:se||s.settings?._autoCreatedPreviewId,',
    's.settings?.selectedPreviewId,$e=s.settings?.atelierDesign?(s.settings._autoCreatedPreviewId||se):(Nt&&Ot.includes(Nt)?Nt:se||s.settings?._autoCreatedPreviewId),');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 模型选择版', 'Atelier 1.2 · 独立预览版');

  return [overlay, app, runner, studio];
}

function fixDesignDisplay() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const previewSize = 640;
  replace(overlay,
    'const step = 442;',
    `const size = ${previewSize};\n  const step = size + 48;`);
  replace(overlay, 'return { x, y, columns, step };', 'return { x, y, columns, step, size };');
  replace(overlay,
    'V.width=400,V.height=400,console.log("[autoConnectPreviewNode]',
    'V.width=designPlacement?.size??400,V.height=designPlacement?.size??400,console.log("[autoConnectPreviewNode]');
  replace(overlay,
    'w.width=400;w.height=400;w.nodeName=t.source.nodeName',
    'w.width=design.size;w.height=design.size;w.nodeName=t.source.nodeName');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app,
    'W=$&&(s.denseOverviewActive||c.canvasProjectBootActive);if(lMe(t.id,W,$&&!x&&!M))',
    'W=$&&(s.denseOverviewActive||c.canvasProjectBootActive);if(lMe(t.id,!t.settings?.atelierDesign&&W,!t.settings?.atelierDesign&&$&&!x&&!M))');
  replace(app, 'pr=x==="low"&&!de&&', 'pr=!e.settings?.atelierDesign&&x==="low"&&!de&&');
  replace(app, 'no=Xie({hasStableMediaContent:Kn,', 'no=!e.settings?.atelierDesign&&Xie({hasStableMediaContent:Kn,');
  replace(app,
    'Vr!==!1,Ys=Pi||ws(e.id)',
    'Vr!==!1&&!e.settings?.atelierDesign,Ys=Pi||ws(e.id)');

  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  const previewSourceLookup = `function atelierHasDesignSource(nodeId,nodes,connections){return Bd(nodes,connections,nodeId).some(node=>node.settings?.atelierDesign)}\n`;
  const originalPreviewHook = `function useAtelierPreviewOriginal(assetId,enabled){
  const [loaded,setLoaded]=S.useState(null);
  S.useEffect(()=>{
    if(!enabled||!assetId)return;
    let cancelled=false,objectUrl;
    import("./main-xkQ69z1P.js").then(module=>module.lQ.assetStore.getAssetBlob(assetId)).then(blob=>{
      if(cancelled||!blob?.size)return;
      objectUrl=URL.createObjectURL(blob);
      setLoaded({assetId,url:objectUrl});
    }).catch(()=>{});
    return ()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl);setLoaded(current=>current?.url===objectUrl?null:current)};
  },[assetId,enabled]);
  return enabled&&loaded&&loaded.assetId===assetId?loaded.url:"";
}\n`;
  replace(core, 'const Rf=({node:e,documentSession:t,', `${previewSourceLookup}${originalPreviewHook}const Rf=({node:e,documentSession:t,`);
  replace(core,
    'Gt=e.previewType==="video",{content:an,isLoading:Ys}=ko(ht,',
    'Gt=e.previewType==="video",atelierDesignPreview=!Gt&&atelierHasDesignSource(e.id,C,A),atelierOriginal=useAtelierPreviewOriginal(gt,!on&&atelierDesignPreview&&O>=0.65),{content:an,isLoading:Ys}=ko(ht,');
  replace(core,
    'de=jr||ps||Rn[0]||ue[0]||null,yt=ue.length>1',
    'de=atelierOriginal||jr||ps||Rn[0]||ue[0]||null,yt=ue.length>1');
  replace(core, 'Re=520,_e=e.width>=360?e.width:400;', `Re=atelierDesignPreview?Math.max(${previewSize},e.height):520,_e=e.width>=360?e.width:400;`);
  replace(core,
    'children:[o.jsx("div",{className:w?"h-full w-full":"pointer-events-none absolute inset-0 z-0 overflow-hidden",children:o.jsx(Cl,',
    'children:[!s.settings?.atelierDesign&&o.jsx("div",{className:w?"h-full w-full":"pointer-events-none absolute inset-0 z-0 overflow-hidden",children:o.jsx(Cl,');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  repairPreviewZoomTransition(core);
  showDesignOriginalWithoutSelection(core);
  keepVisibleDesignPreview(app, core);
  replace(studio, 'Atelier 1.2 · 独立预览版', 'Atelier 1.2 · 设计预览修复版 5');
  return [overlay, app, core, studio];
}

function repairPreviewZoomTransition(core) {
  replace(core,
    'return ()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl);setLoaded(current=>current?.url===objectUrl?null:current)};',
    `return ()=>{
      cancelled=true;
      const lastUrl=objectUrl;
      if(!lastUrl)return;
      objectUrl=undefined;
      URL.revokeObjectURL(lastUrl);
      setLoaded(current=>current?.url===lastUrl?null:current);
    };`);
  replace(core,
    `import("./main-xkQ69z1P.js").then(module=>module.lQ.assetStore.getAssetBlob(assetId)).then(blob=>{
      if(cancelled||!blob?.size)return;
      objectUrl=URL.createObjectURL(blob);
      setLoaded({assetId,url:objectUrl});
    }).catch(()=>{});`,
    `import("./main-xkQ69z1P.js").then(module=>module.lQ.assetStore.getAssetBlob(assetId)).then(async blob=>{
      if(cancelled||!blob?.size)return;
      objectUrl=URL.createObjectURL(blob);
      const image=new Image();
      image.src=objectUrl;
      await image.decode();
      if(!cancelled)setLoaded({assetId,url:objectUrl});
    }).catch(()=>{
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      objectUrl=undefined;
    });`);
  replace(core,
    'function Zu({node:e,isDark:t,nodes:n,connections:s}){const{src:c,onMediaError:a}=Ju(e,n,s),i=u.useRef("");c.trim()&&(i.current=c);const p=c.trim()||i.current;return o.jsx(il,{src:p,',
    `function Zu({node:e,isDark:t,nodes:n,connections:s,preferDesignOriginal=false}){
      const {src:c,onMediaError:a}=Ju(e,n,s),i=u.useRef("");
      if(c.trim())i.current=c;
      const assetId=e._contentAssetId||e.settings?._contentAssetId;
      const original=useAtelierPreviewOriginal(assetId,preferDesignOriginal&&e.previewType!=="video");
      const p=original||c.trim()||i.current;
      return o.jsx(il,{src:p,`);
  replace(core,
    'case"preview":return g(s)?o.jsx(Zu,{node:s,isDark:c.isDark,nodes:i.nodes,connections:i.connections}):',
    'case"preview":return g(s)?o.jsx(Zu,{node:s,isDark:c.isDark,nodes:i.nodes,connections:i.connections,preferDesignOriginal:c.view.zoom>=0.65&&atelierHasDesignSource(s.id,i.nodes,i.connections)}):');
}

function upgradeDesignPreview() {
  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  replace(core,
    'return enabled&&loaded?.assetId===assetId?loaded.url:"";',
    'return enabled&&loaded&&loaded.assetId===assetId?loaded.url:"";');
  replace(core,
    'case"preview":return g(s)&&!(c.view.zoom>=0.65&&atelierHasDesignSource(s.id,i.nodes,i.connections))?o.jsx(Zu,',
    'case"preview":return g(s)?o.jsx(Zu,');
  repairPreviewZoomTransition(core);
  showDesignOriginalWithoutSelection(core);
  const app = assetRecord('App-sGdcAbM1.js');
  keepVisibleDesignPreview(app, core);
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 设计预览修复版', 'Atelier 1.2 · 设计预览修复版 5');
  return [app, core, studio];
}

function showDesignOriginalWithoutSelection(core) {
  replace(core,
    'import("./main-xkQ69z1P.js").then(module=>module.lQ.assetStore.getAssetBlob(assetId)).then(async blob=>{',
    `import("./main-xkQ69z1P.js").then(async ({lQ:assetStore,mk:localCache})=>{
      if(localCache?.isAvailable()&&localCache.hasAsset(assetId)){
        const cached=await localCache.readAsset(assetId).catch(()=>null);
        if(cached?.blob?.size)return cached.blob;
      }
      return assetStore.getAssetBlob(assetId);
    }).then(async blob=>{`);
  replace(core,
    'const p=original||c.trim()||i.current;',
    `const [failedOriginal,setFailedOriginal]=u.useState("");
      const direct=preferDesignOriginal&&e.previewType!=="video";
      const savedContent=typeof e.content==="string"&&/^(data:image\\/|blob:|https?:\\/\\/)/i.test(e.content)?e.content:"";
      const thumbnail=c.trim()||i.current||(direct?savedContent:"");
      const p=original&&original!==failedOriginal?original:thumbnail;
      if(direct&&p)return o.jsx("div",{className:"relative h-full w-full overflow-hidden rounded-2xl pointer-events-none",children:o.jsx("img",{
        src:p,alt:"",loading:"eager",draggable:false,className:"absolute inset-0 h-full w-full object-contain",
        onError:()=>{if(p===original)setFailedOriginal(p);else a?.()}
      })});`);
  replace(core,
    'case"preview":return g(s)?o.jsx(Zu,{node:s,isDark:c.isDark,nodes:i.nodes,connections:i.connections,preferDesignOriginal:c.view.zoom>=0.65&&atelierHasDesignSource(s.id,i.nodes,i.connections)}):',
    `case"preview":{
      const preferDesignOriginal=c.view.zoom>=0.65&&s.previewType!=="video"&&atelierHasDesignSource(s.id,i.nodes,i.connections);
      const selected=a.selectedNodeId===s.id||a.selectedNodeIds?.has(s.id);
      if(preferDesignOriginal&&!selected||g(s))return o.jsx(Zu,{node:s,isDark:c.isDark,nodes:i.nodes,connections:i.connections,preferDesignOriginal});
      return `);
  replace(core, '});default:return null}}export{Dh as CoreNodesGroup};', '});}default:return null}}export{Dh as CoreNodesGroup};');
}

function extendDesignPreview() {
  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  if (!repairAllZooms) showDesignOriginalWithoutSelection(core);
  const app = assetRecord('App-sGdcAbM1.js');
  keepVisibleDesignPreview(app, core);
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  const previousVersion = repairAllZooms ? 4 : 3;
  replace(studio, `Atelier 1.2 · 设计预览修复版 ${previousVersion}`, 'Atelier 1.2 · 设计预览修复版 5');
  return [app, core, studio];
}

function keepVisibleDesignPreview(app, core) {
  replace(app,
    'W=$&&(s.denseOverviewActive||c.canvasProjectBootActive);if(lMe(t.id,!t.settings?.atelierDesign&&W,!t.settings?.atelierDesign&&$&&!x&&!M))',
    `W=$&&(s.denseOverviewActive||c.canvasProjectBootActive);
  const designPreview=d.useMemo(()=>t.type==="preview"&&u.connections.some(connection=>connection.to===t.id&&u.nodes.some(node=>node.id===connection.from&&node.settings?.atelierDesign)),[t.type,t.id,u.connections,u.nodes]);
  const keepDesignPanelOrPreview=t.settings?.atelierDesign||designPreview&&(s.mediaContentInView||s.canvasStrictInView||x);
  if(lMe(t.id,!keepDesignPanelOrPreview&&W,!keepDesignPanelOrPreview&&$&&!x&&!M))`);
  replace(core, 'const preferDesignOriginal=c.view.zoom>=0.65&&s.previewType!=="video"&&atelierHasDesignSource(s.id,i.nodes,i.connections);',
    'const preferDesignOriginal=s.previewType!=="video"&&s.previewType!=="audio"&&atelierHasDesignSource(s.id,i.nodes,i.connections);');
  replace(core,
    'atelierOriginal=useAtelierPreviewOriginal(gt,!on&&atelierDesignPreview&&O>=0.65)',
    'atelierOriginal=useAtelierPreviewOriginal(gt,!on&&atelierDesignPreview)');
  replace(core,
    'const thumbnail=c.trim()||i.current||(direct?savedContent:"");',
    'const thumbnail=(direct&&savedContent.startsWith("data:image/")?savedContent:"")||c.trim()||i.current||(direct?savedContent:"");');
}

function makeDesignOutputsEditable() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  replace(overlay, 'function atelierDesignOutput(source, nodes, count) {', `function atelierEditableOutputName(kind){
  const label={variation:"产品变体",view:"新视图",modify:"修改"}[kind]||"设计";
  return label+" · 可编辑原图";
}

function atelierDesignOutput(source, nodes, count) {`);
  replace(overlay,
    'if(designPlacement){V.x=designPlacement.x;V.y=designPlacement.y;}V.width=',
    'if(designPlacement){V.x=designPlacement.x;V.y=designPlacement.y;V.settings={...V.settings,atelierEditableOutput:{sourceId:e.id,name:atelierEditableOutputName(e.settings?.atelierDesign?.kind)}};}V.width=');
  replace(overlay,
    'if(design){delete x.atelierDesign;x.compactImageWidget=true;w.width=design.size;',
    'if(design){const kind=x.atelierDesign?.kind;delete x.atelierDesign;delete x.selectedPreviewId;delete x._autoCreatedPreviewId;x.atelierEditableOutput={sourceId:w.id,name:atelierEditableOutputName(kind)};x.compactImageWidget=true;w.width=design.size;');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app, 'function w2e({history:e,connections:t,setNodes:n}){', `function finalizeAtelierEditableOutputs(nodes,connections,history){
  if(!nodes.some(node=>node.settings?.atelierEditableOutput))return nodes;
  const byId=new Map(nodes.map(node=>[node.id,node]));
  const byTarget=new Map();
  for(const entry of history){
    if(entry.status!=="completed"||entry.type!=="image")continue;
    const targetId=entry.targetPreviewId||entry.sourceNodeId;
    const target=byId.get(targetId);
    if(target?.settings?.atelierEditableOutput?.sourceId!==entry.sourceNodeId||byTarget.has(targetId))continue;
    byTarget.set(targetId,entry);
  }
  if(!byTarget.size)return nodes;
  let changed=false;
  const updated=nodes.map(node=>{
    const entry=byTarget.get(node.id);
    if(!entry||node.isGenerating||node.settings?.isGenerating||!node.content)return node;
    if(node.type!=="preview"&&node.type!=="gen-image")return node;
    const source=byId.get(entry.sourceNodeId);
    if(!source||source.isGenerating||source.settings?.isGenerating)return node;
    if(node.type==="preview"&&!connections.some(connection=>connection.from===source.id&&connection.to===node.id))return node;
    const resultAssetId=entry._assetId||node._contentAssetId||node.settings?._contentAssetId;
    const originalUrl=entry._ossRemoteUrl||entry.originalUrl;
    const content=typeof originalUrl==="string"&&originalUrl.trim()?originalUrl:node.content;
    const {previewType,selectedPreviewImage,previewMjImages,...base}=node;
    const settings={mediaType:"image"};
    if(resultAssetId){
      settings._assetId=resultAssetId;
      settings._contentAssetId=resultAssetId;
      if(source.settings?._localCacheAssetId===resultAssetId)settings._localCacheAssetId=resultAssetId;
    }
    changed=true;
    return {...base,type:"input-image",nodeName:node.settings.atelierEditableOutput.name,prompt:"",content,
      _contentAssetId:resultAssetId,isGenerating:false,errorMsg:void 0,settings};
  });
  return changed?updated:nodes;
}
function w2e({history:e,connections:t,setNodes:n,nodes:currentNodes}){`);
  replace(app,
    'n(i=>y2e(i,t,e,o.current,s))},[t,e,n]),r}',
    'n(i=>y2e(i,t,e,o.current,s))},[t,e,n]),d.useEffect(()=>{if(currentNodes.some(node=>node.settings?.atelierEditableOutput))n(nodes=>finalizeAtelierEditableOutputs(nodes,t,e))},[currentNodes,t,e,n]),r}');
  replace(app, 'w2e({history:vr,connections:Je,setNodes:Ue})', 'w2e({history:vr,connections:Je,setNodes:Ue,nodes:Le})');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 设计预览修复版 5', 'Atelier 1.2 · 可编辑输出版');
  return [overlay, app, studio];
}

function polishEditableDesignOutputs() {
  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  replace(core,
    'const selected=a.selectedNodeId===s.id||a.selectedNodeIds?.has(s.id);\n      if(preferDesignOriginal&&!selected||g(s))',
    'const selected=a.selectedNodeId===s.id||a.selectedNodeIds?.has(s.id);\n      const designOutputPending=Boolean(s.settings?.atelierEditableOutput&&!s.content);\n      if(!designOutputPending&&(preferDesignOriginal&&!selected||g(s)))');
  replace(core,
    'return o.jsx(Rf,{documentSession:i.documentSession,node:s,isDark:c.isDark,',
    'return o.jsx(Rf,{documentSession:i.documentSession,node:s,designOutputPending,isDark:c.isDark,');
  replace(core,
    'const Rf=({node:e,documentSession:t,isDark:n,',
    'const Rf=({node:e,documentSession:t,designOutputPending=false,isDark:n,');
  replace(core,
    'const Mt=nt.generating||J||Ye,wt=',
    'const Mt=designOutputPending?!nt.error&&!e.errorMsg:nt.generating||J||Ye,wt=');
  replace(core,
    '!Qt&&!Sn&&(Bt.length>0||_n||Ye)&&(Mt||ye)',
    '!Qt&&!Sn&&(designOutputPending||Bt.length>0||_n||Ye)&&(Mt||ye)');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app,
    'if(entry.status!=="completed"||entry.type!=="image")continue;',
    'if(entry.type!=="image"||!["completed","failed","cancelled","canceled"].includes(entry.status))continue;');
  replace(app,
    'if(!entry||node.isGenerating||node.settings?.isGenerating||!node.content)return node;',
    `if(!entry)return node;
    if(entry.status!=="completed"){
      const errorMsg=entry.errorMsg||entry.error||"生成未完成";
      if(node.errorMsg===errorMsg)return node;
      changed=true;
      return {...node,isGenerating:false,errorMsg};
    }
    if(node.isGenerating||node.settings?.isGenerating||!node.content)return node;`);

  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  replace(overlay, 'function AtelierDesignPanel({ node, nodes,', `function useAtelierModifyPanelHeight(node,updateNode,enabled){
  const panelRef=r.useRef(null);
  const lastHeight=r.useRef(node.height);
  lastHeight.current=node.height;
  r.useLayoutEffect(()=>{
    const panel=panelRef.current;
    if(!enabled||!panel)return;
    const alignHeight=()=>{
      const height=panel.offsetHeight;
      if(height<=0||Math.abs((lastHeight.current??0)-height)<2)return;
      lastHeight.current=height;
      updateNode(node.id,{height});
    };
    const observer=new ResizeObserver(alignHeight);
    observer.observe(panel);
    alignHeight();
    return ()=>observer.disconnect();
  },[node.id,updateNode,enabled]);
  return panelRef;
}

function AtelierDesignPanel({ node, nodes,`);
  replace(overlay,
    'const state = node.settings.atelierDesign;\n  const isFreeView',
    'const state = node.settings.atelierDesign;\n  const fitPanelToControls = state.kind === "modify";\n  const panelRef = useAtelierModifyPanelHeight(node, updateNode, fitPanelToControls);\n  const isFreeView');
  replace(overlay,
    "className: 'ad-panel ' + (isDark ? 'ad-dark' : 'ad-light'),\n    'data-atelier-design-node': state.kind,",
    "className: 'ad-panel ' + (isDark ? 'ad-dark' : 'ad-light'),\n    ref: fitPanelToControls ? panelRef : undefined,\n    style: fitPanelToControls ? { height: 'auto', flex: '0 0 auto' } : undefined,\n    'data-atelier-design-node': state.kind,");

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 可编辑输出版', 'Atelier 1.2 · 可编辑输出版 2');
  return [core, app, overlay, studio];
}

function changeCodexWorker() {
  const oldPath = Buffer.from('electron/codex-image-worker.mjs');
  const newPath = Buffer.from('electron/codex-quick-worker.mjs');
  if (oldPath.length !== newPath.length) throw new Error('Codex 工作程序路径长度不一致。');
  const offsets = [];
  for (let offset = exe.indexOf(oldPath); offset !== -1; offset = exe.indexOf(oldPath, offset + oldPath.length)) {
    offsets.push(offset);
  }
  if (offsets.length !== 3) throw new Error('找不到预期的 Codex 工作程序路径。');
  for (const offset of offsets) newPath.copy(exe, offset);
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 可编辑输出版 2', 'Atelier 1.2 · Codex 快速回传版');
  return [studio];
}

function useOriginalAnglePanel() {
  const native = assetRecord('MultiAngleController-BNKiNeUG.js');
  replace(native, 'embedded:n=!1,confirmToComposer:b=!1})', 'embedded:n=!1,confirmToComposer:b=!1,atelierInline=false})');
  replace(native, 'X=J(f||void 0,128,{fallbackToSource:!1})', 'X=J(f||void 0,128,{fallbackToSource:atelierInline})');
  replace(native, '!n&&I,e.jsxs("div",{"data-angle-body"', '(!n||atelierInline)&&I,e.jsxs("div",{"data-angle-body"');
  replace(native, 'children:[n&&e.jsxs(e.Fragment,{children:[I,', 'children:[n&&!atelierInline&&e.jsxs(e.Fragment,{children:[I,');
  replace(native, 'n&&e.jsxs("div",{"data-angle-footer"', 'n&&!atelierInline&&e.jsxs("div",{"data-angle-footer"');

  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const importAnchor = 'const atelierDesignCss = ';
  replace(overlay, importAnchor, `import {MultiAngleController as AtelierNativeAngleController} from "./MultiAngleController-BNKiNeUG.js";
import {a as atelierNativeCameraAngles, b as atelierNativeCameraPrompt, n as atelierNormalizeNativeAngle} from "./qwenMultiangleCamera-eygMUUIV.js";
${importAnchor}`);
  replace(overlay, ',b$ as AtelierOrbitIcon} from "./icons-BkHPZJ1K.js";', '} from "./icons-BkHPZJ1K.js";');
  const cssRecord = overlay.contents.match(/const atelierDesignCss = ("[^\n]*");\n/);
  if (!cssRecord) throw new Error('找不到设计节点样式。');
  let css = JSON.parse(cssRecord[1]);
  css = css.replace(/  --ad-bg: #202623;[\s\S]*?  --ad-ink: #233218;/, `  --ad-bg: var(--qiaodoumayi-node-bg, #1f1f1f);
  --ad-surface: var(--qiaodoumayi-node-surface-hover, #292929);
  --ad-border: var(--qiaodoumayi-node-border, rgba(255,255,255,.08));
  --ad-text: var(--qiaodoumayi-node-text, #cccccc);
  --ad-muted: var(--qiaodoumayi-node-text-muted, rgba(204,204,204,.6));
  --ad-accent: #fafafa;
  --ad-ink: #18181b;`);
  css = css.replace(/  --ad-bg: #f4f7f3;[\s\S]*?  --ad-ink: #fff;/, `  --ad-bg: #fff;
  --ad-surface: #f4f4f5;
  --ad-border: rgba(0,0,0,.10);
  --ad-text: #18181b;
  --ad-muted: #71717a;
  --ad-accent: #18181b;
  --ad-ink: #fff;`);
  css = css.replace('border-radius: 12px;\n  background: var(--ad-bg);', 'border-radius: var(--qiaodoumayi-node-radius, 16px);\n  background: var(--ad-bg);');
  css = css.replace('.ad-panel button, .ad-panel select, .ad-panel textarea { color:', '.ad-panel button:not(:where(.ad-native-angle button)), .ad-panel select, .ad-panel textarea { color:');
  css = css.replace('background: #202a23; color: white;', 'background: var(--ad-bg); color: var(--ad-text);');
  const firstOldViewRule = css.indexOf('.ad-view-tabs');
  if (firstOldViewRule < 0) throw new Error('找不到原自定义角度样式。');
  css = css.slice(0, firstOldViewRule);
  css += `
.ad-native-angle { container-type: inline-size; min-width: 0; }
.ad-native-angle [data-multi-angle-panel] { width: 100%; max-width: none; background: var(--ad-bg); color: var(--ad-text); border-color: var(--ad-border); }
.ad-native-angle [data-angle-mode] { padding: 8px; }
.ad-native-angle [data-angle-body] { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 0 8px 8px; }
.ad-native-angle [data-angle-body] > :first-child { width: 100%; height: 168px; }
.ad-native-angle [data-angle-controls] { min-height: 0; }
.ad-native-angle [data-angle-sliders] { display: grid; gap: 4px; }
.ad-native-angle [data-angle-sliders] > * { margin: 0; }
@container (min-width: 420px) {
  .ad-native-angle [data-angle-body] { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); }
  .ad-native-angle [data-angle-body] > :first-child { height: 194px; }
}
`;
  replace(overlay, cssRecord[0], `const atelierDesignCss = ${JSON.stringify(css)};\n`);

  const remove = (first, last, replacement = '') => {
    const start = overlay.contents.indexOf(first);
    const end = overlay.contents.indexOf(last, start + first.length);
    if (start < 0 || end < 0) throw new Error(`找不到完整的设计控件范围 ${first}`);
    replace(overlay, overlay.contents.slice(start, end), replacement);
  };
  remove('const atelierViewPoints = [', 'const atelierDesignRecipes = {');
  remove('function AtelierViewDiagram(', 'function atelierViewReferenceKey(');
  remove('function atelierViewPreview(', 'function atelierDesignDirection(', `function atelierNativeAngle(state){
  if(state.nativeAngle)return atelierNormalizeNativeAngle(state.nativeAngle);
  const hasSavedAngles=Number.isFinite(state.yaw)||Number.isFinite(state.pitch);
  return atelierNormalizeNativeAngle({
    rotation:hasSavedAngles?atelierViewYaw(state.yaw||0):60,
    tilt:hasSavedAngles?(state.pitch||0):35,
    scale:1, viewMode:hasSavedAngles?"camera":"subject", angleProtocol:"wavespeed-v1",
  });
}

`);
  replace(overlay,
    "if (state.kind === 'view') {\n    const yaw = atelierDesignValue(state.yaw, -180, 180);",
    "if (state.kind === 'view') {\n    if (state.viewMode !== 'series') return prompt + '\\n' + atelierNativeCameraPrompt(atelierNativeAngle(state));\n    const yaw = atelierDesignValue(state.yaw, -180, 180);");
  replace(overlay,
    "const [azimuth, elevation] = state.viewMode === 'series' ? angles[index % angles.length] : [yaw, pitch];",
    'const [azimuth, elevation] = angles[index % angles.length];');
  replace(overlay, '    const yaw = atelierDesignValue(state.yaw, -180, 180);\n    const pitch = atelierDesignValue(state.pitch, -35, 90);\n', '');
  replace(overlay, 'const fitPanelToControls = state.kind === "modify";', 'const fitPanelToControls = state.kind === "modify" || state.kind === "view";');
  replace(overlay, "  const isFreeView = state.kind === 'view' && state.viewMode === 'free';\n", '');
  replace(overlay,
    "    const camera = current.kind === 'view' ? {\n      referenceKey,\n      yaw: current.viewMode === 'series' ? 0 : atelierViewYaw(current.yaw || 0),\n      pitch: current.viewMode === 'series' ? 0 : current.pitch || 0,\n    } : undefined;",
    `    const camera = current.kind === 'view' ? {
      referenceKey,
      ...(current.viewMode === 'series' ? { yaw: 0, pitch: 0 } : atelierNativeCameraAngles(atelierNativeAngle(current))),
    } : undefined;`);
  remove('  const yaw = state.yaw || 0;', '  const modify = select(', `  const viewMode = state.viewMode === 'series' ? 'series' : 'native';
  const nativeAngle = r.useMemo(() => atelierNativeAngle(state), [state.nativeAngle, state.yaw, state.pitch]);
  const sourceRef = refs[0];
  const angleSource = sourceRef && (thumbs[sourceRef.referenceThumbSrc] || sourceRef.referenceThumbSrc || sourceRef.imgSrc);
  const view = state.kind === 'view' ? h('div', { className: 'ad-controls', children: [
    buttons('输出视图', viewMode, [['native', '单视角'], ['series', '四视图']], (mode) => {
      if (mode === viewMode) return;
      const batch = mode === 'series' ? 4 : 1;
      updateDesign({ viewMode: mode }, { batchCount: batch, batchSize: batch });
    }),
    viewMode === 'series' ? h('p', { className: 'ad-empty', children: '正面、右侧、背面、左侧' }, 'series')
      : h('div', { className: 'ad-native-angle ad-interactive', children: h(AtelierNativeAngleController, {
        isOpen: true, isVisible: true, isDark, embedded: true, atelierInline: true,
        config: nativeAngle, previewImageUrl: angleSource,
        onConfigChange: (angle) => updateDesign({ nativeAngle: angle }),
      }) }, 'native-angle'),
  ] }) : null;

`);
  replace(overlay, '        isFreeView ? null : referenceStrip,', '        referenceStrip,');
  remove("        isFreeView ? h('details', {", "      ] }, 'body'),", '        ...generationSettings,\n');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app, 'size:{width:330,height:536},defaultSettings:{...o,compactImageWidget:false',
    'size:{width:e==="atelier-design-view"?520:330,height:536},defaultSettings:{...o,compactImageWidget:false');
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · Codex 快速回传版', 'Atelier 1.2 · 原生角度面板版');
  return [native, overlay, app, studio];
}

function connectDesignTextToCodex() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  replace(overlay,
    'await yi();const qe=me.type==="gen-image"?Gf(we.batchSize??we.batchCount):1,designPlacement=',
    `await yi();
  const atelierUpstreamForRun=we.atelierDesign&&we.model==="codex-image"
    ? {atelierDesignUpstreamText:Vd({nodeId:e.id,connections:$,nodes:O})} : {};
  const qe=me.type==="gen-image"?Gf(we.batchSize??we.batchCount):1,designPlacement=`);
  replace(overlay,
    'prompt:atelierDesignOption(k,we.atelierDesign,0,qe),settings:ts,isGenerating:!0',
    '...atelierUpstreamForRun,prompt:atelierDesignOption(k,we.atelierDesign,0,qe),settings:ts,isGenerating:!0');
  replace(overlay,
    'W({...Ps,prompt:atelierDesignOption(k,we.atelierDesign,jt+1,qe),',
    'W({...Ps,...atelierUpstreamForRun,prompt:atelierDesignOption(k,we.atelierDesign,jt+1,qe),');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app, 'function o_(e,t){', `function mergeAtelierCodexText(node,nodes,connections){
  if(!node.settings?.atelierDesign&&typeof node.atelierDesignUpstreamText!=="string")return node;
  const {atelierDesignUpstreamText:snapshot,...generationNode}=node;
  const upstreamText=typeof snapshot==="string"?snapshot:aU({nodeId:node.id,nodes,connections});
  return {...generationNode,prompt:QFe(node.prompt,upstreamText,Boolean(upstreamText.trim()))};
}
function o_(e,t){`);
  replace(app,
    'return OZ({node:h,updateNode:(w,b)=>',
    'return OZ({node:mergeAtelierCodexText(h,e.nodes,e.connections),updateNode:(w,b)=>');
  replace(app,
    '[a,t,e.updateNode,e.setHistory,e.generateId,e.getConnectedInputImages,e.getConnectedInputItems]),c=d.useCallback((...g)=>',
    '[a,t,e.updateNode,e.setHistory,e.generateId,e.getConnectedInputImages,e.getConnectedInputItems,e.nodes,e.connections]),c=d.useCallback((...g)=>');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 原生角度面板版', 'Atelier 1.2 · 文本联动版');
  return [app, overlay, studio];
}

function showFlowWithNativeBrowser() {
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  // Use the same browser-bridge capability that the Flow generation adapter checks.
  replace(studio, '(E.id!=="flow-web"||Lc())', '(E.id!=="flow-web"||lr.native)');
  replace(studio, 'Atelier 1.2 · 文本联动版', 'Atelier 1.2 · Flow 渠道修复版');
  return [studio];
}

function useNativeDesignImageNodes() {
  const app = assetRecord('App-sGdcAbM1.js');
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  const start = app.contents.indexOf('function finalizeAtelierEditableOutputs(');
  const end = app.contents.indexOf('function w2e({history:', start);
  if (start < 0 || end < 0) throw new Error('找不到设计节点成品转换逻辑。');
  replace(app, app.contents.slice(start, end), `function finalizeAtelierEditableOutputs(nodes,history){
  const canConvert=node=>node.type==="preview"
    ? (!node.previewType||node.previewType==="image")
    : node.type==="gen-image"&&!node.settings?.atelierDesign&&Boolean(node.settings?.atelierEditableOutput);
  const candidates=nodes.filter(canConvert);
  if(!candidates.length)return nodes;
  const byId=new Map(nodes.map(node=>[node.id,node]));
  const entries=new Map();
  for(const entry of history){
    if(entry.type!=="image"||!entry.sourceNodeId)continue;
    const target=byId.get(entry.targetPreviewId||entry.sourceNodeId);
    if(!target||!canConvert(target)||entries.has(target.id))continue;
    const marker=target.settings?.atelierEditableOutput;
    if(marker?marker.sourceId!==entry.sourceNodeId:
      !(entry.status==="completed"&&entry.targetPreviewId&&byId.get(entry.sourceNodeId)?.settings?.atelierDesign))continue;
    entries.set(target.id,entry);
  }
  let changed=false;
  const result=nodes.map(node=>{
    if(!canConvert(node)||node.isGenerating||node.settings?.isGenerating)return node;
    const saved=node.settings??{};
    const marker=saved.atelierEditableOutput;
    const entry=entries.get(node.id);
    if(!marker&&!entry)return node;
    const assetId=node._contentAssetId||saved._contentAssetId||saved._localPreviewAssetId||saved._localCacheAssetId||saved._assetId;
    const historyAssetId=entry?._assetId;
    const originalUrl=saved.previewOssRemoteUrl||saved._ossRemoteUrl||node._ossRemoteUrl;
    const nodeContent=node.content||node.selectedPreviewImage;
    if(!assetId&&!originalUrl&&!nodeContent){
      if(!entry||!["failed","cancelled","canceled"].includes(entry.status))return node;
      const errorMsg=entry.errorMsg||entry.error||"生成未完成";
      if(node.errorMsg===errorMsg)return node;
      changed=true;
      return {...node,isGenerating:false,errorMsg};
    }
    // The output's saved media outranks history, which can refer to a different run or image.
    const matchingHistory=entry?.status==="completed"&&(
      (assetId&&assetId===historyAssetId)||(!assetId&&nodeContent&&nodeContent===entry.url)
    );
    const remote=originalUrl||(matchingHistory?entry._ossRemoteUrl:undefined);
    const original=remote||(matchingHistory?entry.originalUrl:undefined);
    const content=original||nodeContent||"";
    const {previewType,selectedPreviewImage,previewMjImages,_previewMjAssetIds,...base}=node;
    const settings={mediaType:"image"};
    if(assetId){
      settings._assetId=assetId;
      settings._contentAssetId=assetId;
      if([saved._localPreviewAssetId,saved._localCacheAssetId].includes(assetId))settings._localCacheAssetId=assetId;
    }
    if(remote){
      settings._ossRemoteUrl=remote;
      if(saved._globalOssUrlOnly||(!assetId&&matchingHistory&&entry._globalOssUrlOnly))settings._globalOssUrlOnly=true;
      if(saved._ossThumbnailUrl)settings._ossThumbnailUrl=saved._ossThumbnailUrl;
    }
    changed=true;
    return {...base,type:"input-image",nodeName:marker?.name||((node.nodeName||"设计")+" · 可编辑原图"),
      prompt:"",content,_contentAssetId:assetId,isGenerating:false,errorMsg:void 0,settings};
  });
  return changed?result:nodes;
}
`);
  replace(app,
    'if(currentNodes.some(node=>node.settings?.atelierEditableOutput))n(nodes=>finalizeAtelierEditableOutputs(nodes,t,e))',
    'if(currentNodes.some(node=>node.type==="preview"||node.settings?.atelierEditableOutput))n(nodes=>finalizeAtelierEditableOutputs(nodes,e))');
  replace(studio, 'Atelier 1.2 · Flow 渠道修复版', 'Atelier 1.2 · 原生图片交互修复版');
  return [app, studio];
}

function fitModifyPanelToControls() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  // Resizing the node externally does not necessarily resize its form or notify the observer.
  replace(overlay, '},[node.id,updateNode,enabled]);\n  return panelRef;',
    '},[node.id,node.height,updateNode,enabled]);\n  return panelRef;');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app,
    'co=ur(jr?.height??(e.settings?.hasCustomSize&&e.settings.savedNodeHeight!=null?e.settings.savedNodeHeight:e.height),120)',
    'co=ur(e.settings?.atelierDesign?.kind==="modify"?e.height:jr?.height??(e.settings?.hasCustomSize&&e.settings.savedNodeHeight!=null?e.settings.savedNodeHeight:e.height),120)');
  replace(app, 'const o=n?null:r8(e,r),s=!!o',
    'const o=n||e.settings?.atelierDesign?.kind==="modify"?null:r8(e,r),s=!!o');

  const resources = assetRecord('workspaceResourceSync-m8_Yu0LF.js');
  // Keep result pixel dimensions as metadata without sizing the source form from them.
  replace(resources, 'O=!m&&!Wd(u.width,u.height,R,M,i,a)',
    'O=!m&&l.atelierDesign?.kind!=="modify"&&!Wd(u.width,u.height,R,M,i,a)');
  replace(resources,
    'return r===a?t:{...t,x:r.x,y:r.y,width:r.width,height:r.height,settings:r.settings}}function _b',
    'return r===a?t:a.settings.atelierDesign?.kind==="modify"?{...t,settings:r.settings}:{...t,x:r.x,y:r.y,width:r.width,height:r.height,settings:r.settings}}function _b');

  const runner = assetRecord('GenerationRunner-DbbkXEV5.js');
  replace(runner, 'if({...e.settings||{},...t.settings||{}}.hasCustomSize===!0)return t;const a=Zk(e,t);',
    'const settings={...e.settings||{},...t.settings||{}};if(settings.hasCustomSize===!0||settings.atelierDesign?.kind==="modify")return t;const a=Zk(e,t);');
  replace(runner, 'if(!o||a.hasCustomSize===!0)return s;const{width:l,height:r}=Hu(o.w,o.h);',
    'if(!o||a.hasCustomSize===!0||a.atelierDesign?.kind==="modify")return s;const{width:l,height:r}=Hu(o.w,o.h);');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 原生图片交互修复版', 'Atelier 1.2 · 修改节点布局修复版');
  return [overlay, app, resources, runner, studio];
}

function collectCompactAssets(previousSections) {
  const patchIndex = sections.findIndex(section => section.name === previousSections[0]);
  const tail = sections.slice(patchIndex);
  if (patchIndex < 1 || tail.map(section => section.name).join(',') !== previousSections.join(',')) {
    throw new Error('找不到预期的历史补丁区段。');
  }
  let endOffset = sections[patchIndex - 1].offset + sections[patchIndex - 1].length;
  for (const section of tail) {
    if (section.offset !== endOffset) throw new Error('历史补丁区段在文件中不连续。');
    endOffset += section.length;
  }
  if (endOffset !== exe.length) throw new Error('历史补丁区段位于文件中部。');

  const assets = [
    'App-sGdcAbM1.js',
    'CoreNodesGroup-Bb3jSNIi.js',
    'GenerationRunner-DbbkXEV5.js',
    'MultiAngleController-BNKiNeUG.js',
    'StudioRoot-avsB3omU.js',
    'useGenFullOverlayState-DqsfSLeL.js',
  ].map(assetRecord);
  const indexedPointers = new Set(assets.map(asset => asset.record + 16));
  const start = tail[0];
  const final = tail.at(-1);
  const imageBaseHigh = Number(imageBase >> 32n);
  const imageBaseLow = Number(imageBase & 0xffffffffn);
  for (let pointer = 0; pointer + 8 <= start.offset; pointer += 8) {
    if (exe.readUInt32LE(pointer + 4) !== imageBaseHigh) continue;
    const address = exe.readUInt32LE(pointer) - imageBaseLow;
    if (address < start.address || address >= final.address + final.virtualSize) continue;
    if (!indexedPointers.delete(pointer)) throw new Error('发现未知的历史补丁引用，已停止精简。');
  }
  if (indexedPointers.size) throw new Error('部分当前资源没有指向历史补丁区段。');
  return { assets, patchIndex, start, removedBytes: endOffset - start.offset };
}

const compact = restoreDesignImageNodes || fitModifyPanel ? collectCompactAssets(['.adpack'])
  : compactBuild ? collectCompactAssets(['.adprev', '.adview', '.adguard']) : null;
const changedAssets = fitModifyPanel ? fitModifyPanelToControls()
  : restoreDesignImageNodes ? useNativeDesignImageNodes() : [];
const replacements = new Map(changedAssets.map(asset => [asset.record, asset.contents]));
const assets = compact ? [...compact.assets, ...changedAssets.filter(asset =>
  !compact.assets.some(existing => existing.record === asset.record))]
  : repairFlowChannel ? showFlowWithNativeBrowser()
  : mergeDesignText ? connectDesignTextToCodex()
  : nativeAnglePanel ? useOriginalAnglePanel()
  : fastCodexOutput ? changeCodexWorker()
  : polishDesignOutputs ? polishEditableDesignOutputs()
  : editableDesignOutputs ? makeDesignOutputsEditable()
  : extendDesignDisplay ? extendDesignPreview()
  : upgradeDesignDisplay ? upgradeDesignPreview()
  : repairDesignDisplay ? fixDesignDisplay()
  : fixIndependentPreviews();
const align = (size, alignment) => Math.ceil(size / alignment) * alignment;
const payload = assets.map((asset) => ({
  ...asset,
  compressed: compact && !replacements.has(asset.record)
    ? asset.compressed : brotliCompressSync(Buffer.from(replacements.get(asset.record) ?? asset.contents), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
  }),
}));
const last = sections.at(-1);
const headerIndex = compact ? compact.patchIndex : extendDesignDisplay ? sectionCount - 1 : sectionCount;
const header = sectionTable + headerIndex * 40;
if (!extendDesignDisplay && header + 40 > exe.readUInt32LE(optional + 60)) {
  throw new Error('程序头部没有足够的节表空间。');
}
if (extendDesignDisplay && (last.name !== (repairFlowChannel ? '.adpack' : '.adguard') ||
    last.offset + last.length !== exe.length || last.virtualSize > last.length)) {
  throw new Error('上一版的预览资源不在程序末尾。');
}
const startOffset = compact ? compact.start.offset : align(exe.length, fileAlignment);
const startAddress = compact ? compact.start.address : extendDesignDisplay ? last.address + last.length
  : align(last.address + Math.max(last.virtualSize, last.length), sectionAlignment);
const payloadLength = payload.reduce((size, asset) => size + asset.compressed.length, 0);
const rawSize = align(payloadLength, fileAlignment);
const updated = Buffer.alloc(startOffset + rawSize);
exe.copy(updated, 0, 0, compact ? startOffset : exe.length);
if (extendDesignDisplay) {
  updated.writeUInt32LE(last.length + payloadLength, header + 8);
  updated.writeUInt32LE(last.length + rawSize, header + 16);
} else {
  updated.fill(0, header, compact ? sectionTable + sectionCount * 40 : header + 40);
  updated.write(compact ? '.adpack' : upgradeDesignDisplay ? '.adguard' : repairDesignDisplay ? '.adview' : '.adprev', header, 'ascii');
  updated.writeUInt16LE(headerIndex + 1, coff + 2);
  updated.writeUInt32LE(payloadLength, header + 8);
  updated.writeUInt32LE(startAddress, header + 12);
  updated.writeUInt32LE(rawSize, header + 16);
  updated.writeUInt32LE(startOffset, header + 20);
  updated.writeUInt32LE(0x40000040, header + 36);
}
updated.writeUInt32LE(exe.readUInt32LE(optional + 8) - (compact?.removedBytes ?? 0) + rawSize, optional + 8);
updated.writeUInt32LE(align(startAddress + payloadLength, sectionAlignment), optional + 56);
updated.writeUInt32LE(0, optional + 64);

let cursor = 0;
for (const asset of payload) {
  asset.compressed.copy(updated, startOffset + cursor);
  updated.writeBigUInt64LE(imageBase + BigInt(startAddress + cursor), asset.record + 16);
  updated.writeBigUInt64LE(BigInt(asset.compressed.length), asset.record + 24);
  cursor += asset.compressed.length;
}
writeFileSync(target, updated, { flag: 'wx' });
console.log(`已生成 ${basename(target)}：${target}`);
