import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { Script } from 'node:vm';
import { createRequire } from 'node:module';
import { constants, brotliCompressSync, brotliDecompressSync } from 'node:zlib';

const args = process.argv.slice(2);
const brandIcon = args[0] === '--brand-icon';
const iconSource = brandIcon ? args.splice(0, 2)[1] : null;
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
const isolateFlowResults = args[0] === '--isolate-flow-results';
const repairFlowReferences = args[0] === '--repair-flow-references';
const repairFlowNavigation = args[0] === '--repair-flow-navigation';
const sketchFidelity = args[0] === '--sketch-fidelity';
const repairBrowserDisplay = args[0] === '--repair-browser-display';
const repairOriginalOutputs = args[0] === '--original-outputs';
const repairFlowUpload = args[0] === '--flow-upload';
const repairDesignDelivery = args[0] === '--design-delivery';
const repairFlowPicker = args[0] === '--flow-picker';
const designAngles = args[0] === '--design-angles';
const orthographicView = args[0] === '--orthographic-view';
if (orthographicView) args.shift();
if (designAngles) args.shift();
if (repairFlowPicker) args.shift();
if (repairDesignDelivery) args.shift();
if (repairDesignDisplay || editableDesignOutputs || polishDesignOutputs || fastCodexOutput || nativeAnglePanel || mergeDesignText || compactBuild || repairFlowChannel || restoreDesignImageNodes || fitModifyPanel || isolateFlowResults || repairFlowReferences || repairFlowNavigation || sketchFidelity || repairBrowserDisplay || repairOriginalOutputs || repairFlowUpload) args.shift();
const [input, output, ...extra] = args;
if (!input || extra.length) {
  throw new Error('用法：node Atelier_V1.2_Preview_Fix.mjs [--design-display | --editable-outputs | --output-polish | --fast-codex | --native-angle | --merge-design-text | --compact-build | --flow-channel | --native-image-outputs | --fit-modify-panel | --isolate-flow-results | --repair-flow-references | --repair-flow-navigation | --sketch-fidelity | --repair-browser-display | --design-delivery] <源程序.exe> [修复版.exe]');
}
const source = resolve(input);
const defaultName = brandIcon ? 'Atelier-v1.2.9-Windows.exe'
  : orthographicView ? 'Atelier-v1.2.8-Windows.exe'
  : designAngles ? 'Atelier-v1.2.7-Windows.exe'
  : repairFlowPicker ? 'Atelier-v1.2.6-Windows.exe'
  : repairDesignDelivery ? 'Atelier-v1.2.5-Windows.exe'
  : repairFlowUpload ? 'Atelier_V1.2_Flow浏览器确认修复版.exe'
  : repairOriginalOutputs ? 'Atelier_V1.2_原图回传修复版.exe'
  : repairBrowserDisplay ? 'Atelier_V1.2_浏览器显示修复版.exe'
  : sketchFidelity ? 'Atelier_V1.2_草图保形渲染版.exe'
  : repairFlowNavigation ? 'Atelier_V1.2_Flow连接修复版.exe'
  : repairFlowReferences ? 'Atelier_V1.2_Flow参考图修复版.exe'
  : isolateFlowResults ? 'Atelier_V1.2_Flow成品回传修复版.exe'
  : fitModifyPanel ? 'Atelier_V1.2_修改节点布局修复版.exe'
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
const expectedHash = brandIcon ? 'fc20c5e77770940a290d9376f6b4c24022a34e5c9f0b404f4a43c27995472a01'
  : orthographicView ? 'afe7cab83447e703ce881e4319b4ae0aba070801c15aec7bc325f9efe6aa749e'
  : designAngles ? '12e47a420333213659cdf4e5472bb217bef9cb35d6ba226a3a7794cbdeca4cc1'
  : repairFlowPicker ? 'b1454c739758540e1132ff2992c33b3c40d6be84f9a82d213ec4c16c0b99eea5'
  : repairDesignDelivery ? '61ddafa1692f63dd28ee6c5aac49c8f8cc08c5e880dde0ba47f0715da8c46b6d'
  : repairFlowUpload ? '1e360bc64930bf31a9f47b8e7d8bb160492fd5cae3253b6e7f380c8fedf5aa8f'
  : repairOriginalOutputs ? '051509deb104f1ea8ff536e9c039bfa450a7e26357e450a23731bd3c8eea8514'
  : repairBrowserDisplay ? '9bd1638f8091d8bea658008996ce829c40e2e4239a4ba672ffdcedc3941329ef'
  : sketchFidelity ? '76596da905ab22c61d8cbb388c4e89012b4e6c4d0b850fb8e3fa4ffdfa44e77e'
  : repairFlowNavigation ? '74462a5672445d25c150cb87d0674104977e5bb15ec3d4abf484b44cbd050e7b'
  : repairFlowReferences ? 'cbd6c3d3bd6d419ffe0356c8c8a79ec83e0ef555996746982c9ecbf341fbb043'
  : isolateFlowResults ? 'c7d66a0c8616c1fd7729531971401727184b062fe6d5e79f3b51d6283d127e87'
  : fitModifyPanel ? '66997c9ba72948cacd95522c4099a75d0c21b5004bc0fce08b117bd9ab08416f'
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
  if (brandIcon) throw new Error('请使用 Atelier v1.2.8 Windows 发布版。');
  if (orthographicView) throw new Error('请使用 Atelier v1.2.7 Windows 发布版。');
  if (designAngles) throw new Error('请使用 Atelier v1.2.6 Windows 发布版。');
  if (repairFlowPicker) throw new Error('请使用 Atelier v1.2.5 Windows 发布版。');
  const sourceVersion = repairDesignDelivery ? 'v1.2.4 Windows 发布版' : repairFlowUpload ? '原图回传修复版' : repairOriginalOutputs ? '浏览器显示修复版' : repairBrowserDisplay ? '草图保形渲染版' : sketchFidelity ? 'Flow 连接修复版' : repairFlowNavigation ? 'Flow 参考图修复版' : repairFlowReferences ? 'Flow 成品回传修复版' : isolateFlowResults ? '修改节点布局修复版' : fitModifyPanel ? '原生图片交互修复版' : restoreDesignImageNodes ? 'Flow 渠道修复版' : repairFlowChannel ? '文本联动精简版' : compactBuild ? '文本联动版' : mergeDesignText ? '原生角度面板版' : nativeAnglePanel ? 'Codex 快速回传版' : fastCodexOutput ? '可编辑输出版 2' : polishDesignOutputs ? '可编辑输出版'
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

function bindFlowResultsToTheirRuns() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  replace(overlay, 'designPlacement=we.atelierDesign?atelierDesignOutput(me,O,qe):null',
    'designPlacement=we.atelierDesign?{...atelierDesignOutput(me,O,qe),requiresFlowResult:we.model?.startsWith("flow-web:image")===true}:null');
  replace(overlay, 'atelierEditableOutput:{sourceId:e.id,name:atelierEditableOutputName(e.settings?.atelierDesign?.kind)}',
    'atelierEditableOutput:{sourceId:e.id,name:atelierEditableOutputName(e.settings?.atelierDesign?.kind),requiresFlowResult:designPlacement.requiresFlowResult}');
  replace(overlay, 'x.atelierEditableOutput={sourceId:w.id,name:atelierEditableOutputName(kind)};',
    'x.atelierEditableOutput={sourceId:w.id,name:atelierEditableOutputName(kind),requiresFlowResult:design.requiresFlowResult};');

  const app = assetRecord('App-sGdcAbM1.js');
  // A design run has its own output. Legacy Flow entries without a target cannot recover a new output.
  replace(app, 'if(i.atelierDesign&&r)return s(r)?[r]:[];', 'if(i.atelierDesign)return s(r)?[r]:[];');
  replace(app, 'if(!h||h.node.type!=="preview"||String(h.node.content||"").trim())continue;',
    'if(!h||h.node.type!=="preview"||h.node.settings?.atelierEditableOutput?.requiresFlowResult||String(h.node.content||"").trim())continue;');
  replace(app, 'if(!assetId&&!originalUrl&&!nodeContent){\n      if(!entry||!',
    'if(!assetId&&!originalUrl&&!nodeContent||marker?.requiresFlowResult&&entry?.status!=="completed"){\n      if(!entry||!');
  replace(app, 'const remote=originalUrl||(matchingHistory?entry._ossRemoteUrl:undefined);',
    `if(marker?.requiresFlowResult){
      const isOwnResult=node.type==="preview"
        ? Boolean(saved.atelierFlowResultTaskId&&saved.atelierFlowResultTaskId===entry?.id)
        : Boolean(matchingHistory);
      if(!isOwnResult)return node;
    }
    const remote=originalUrl||(matchingHistory?entry._ossRemoteUrl:undefined);`);

  const runner = assetRecord('GenerationRunner-DbbkXEV5.js');
  replace(runner, 'modelName:Ie,sourceNodeId:n.id,time:new Date(Pe).toLocaleTimeString(),startTime:Pe',
    'modelName:Ie,sourceNodeId:n.id,...!ce&&ut==="image"&&n.settings?.atelierDesign?{targetPreviewId:n.settings._autoCreatedPreviewId}:{},time:new Date(Pe).toLocaleTimeString(),startTime:Pe');
  replace(runner, 'recoverOnly:n.flowRecoverOnly,receipt:_t,references:tt,',
    'recoverOnly:n.flowRecoverOnly,receipt:_t,previousReceipt:ut==="image"?n.settings?.flowResultReceipt:void 0,references:tt,');
  replace(runner, 'previewType:wt,connections:l,nodes:r,nodesRef:le,updateNode:D,extra:It})};ut==="video"',
    'previewType:wt,connections:l,nodes:r,nodesRef:le,updateNode:D,extra:!ce&&ut==="image"&&n.settings?.atelierDesign?{...It,atelierFlowResultTaskId:Ke}:It})};ut==="video"');
  replace(runner, 'for(const h of V){if(i){const se=w.find(ue=>ue.id===h);x(h,',
    `for(const h of V){
  const target=w.find(node=>node.id===h);
  const flowTaskId=i&&s==="image"&&target?.settings?.atelierEditableOutput?.requiresFlowResult?j?.atelierFlowResultTaskId:void 0;
  if(i&&!flowTaskId){const se=target;x(h,`);
  // Mark the media on the same update that stores its URL and asset, after preview processing.
  replace(runner, 'await Zl(h,i,s,x,j,w)}for(const h of V)try{',
    `await Zl(h,i,s,flowTaskId?(id,patch)=>x(id,{
    ...patch,settings:{...target.settings,...patch.settings,atelierFlowResultTaskId:flowTaskId},
  }):x,j,w)}for(const h of V)try{`);

  const flow = assetRecord('flowWebGeneration--Zwx2_ml.js');
  replace(flow, 'download, recoverOnly, savedId })', 'download, recoverOnly, savedId, previousMediaId })');
  replace(flow, 'state.before = new Set(tiles().map(t => mediaId(t,tileMedia(t))).filter(Boolean));',
    'state.before = new Set([previousMediaId, ...tiles().map(t => mediaId(t,tileMedia(t)))].filter(Boolean));');
  replace(flow, 'recoverOnly:A,receipt:v,onMatched:P})', 'recoverOnly:A,receipt:v,previousReceipt:previous,onMatched:P})');
  replace(flow, 't("submit",{prompt:l})', 't("submit",{prompt:l,previousMediaId:previous?.project===T?previous.mediaId:void 0})');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 修改节点布局修复版', 'Atelier 1.2 · Flow 成品回传修复版');
  return [app, flow, overlay, runner, studio];
}

function fixFlowDesignReferences() {
  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  // Keep upstream generation status for the animation while blocking upstream media.
  replace(core, 'ln=!!(e._expandPending', 'ln=Boolean(Te.atelierEditableOutput)||!!(e._expandPending');
  replace(core, 'Yt=S.useMemo(()=>{const l=pt.filter(x=>',
    'Yt=S.useMemo(()=>{if(Te.atelierEditableOutput)return[];const l=pt.filter(x=>');
  replace(core, 'return d},[pt]),ns=S.useMemo(()=>{const l=pt.filter(h=>',
    'return d},[pt,Te.atelierEditableOutput]),ns=S.useMemo(()=>{if(Te.atelierEditableOutput)return{images:[],videos:[]};const l=pt.filter(h=>');
  replace(core, 'return{images:d,videos:x}},[pt,Ur]),lr=Ts(',
    'return{images:d,videos:x}},[pt,Ur,Te.atelierEditableOutput]),lr=Ts(');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app, 'const settings={mediaType:"image"};\n    if(assetId){',
    `const settings={mediaType:"image"};
    const flowReference=saved.atelierFlowReference||(entry?.status==="completed"?entry.flowResultReceipt:void 0);
    if(flowReference?.project&&flowReference?.mediaId)settings.atelierFlowReference={project:flowReference.project,mediaId:flowReference.mediaId};
    if(assetId){`);

  const runner = assetRecord('GenerationRunner-DbbkXEV5.js');
  replace(runner, 'async function In(e){', `function findFlowReferenceReceipt(url,assetId,nodeId,nodes,connections){
  const upstream=connections.filter(link=>link.to===nodeId).map(link=>nodes.find(node=>node.id===link.from)).filter(Boolean);
  const imageAsset=node=>node._contentAssetId||node.settings?._contentAssetId||node.settings?._localCacheAssetId||node.settings?._assetId;
  const ref=upstream.find(node=>node.type==="input-image"&&(
    assetId?imageAsset(node)===assetId:[node.content,node.settings?._canvasDisplayPreviewUrl].some(value=>value&&value===url)
  ));
  if(!ref)return;
  if(ref.settings?.atelierFlowReference)return ref.settings.atelierFlowReference;
  const refAsset=imageAsset(ref);
  if(!refAsset)return;
  const source=connections.filter(link=>link.to===ref.id).map(link=>nodes.find(node=>node.id===link.from)).find(node=>
    node?.type==="gen-image"&&!node.isGenerating&&!node.settings?.isGenerating&&!node.errorMsg&&!node.settings?.error
    &&imageAsset(node)===refAsset&&node.settings?.flowResultReceipt
    &&(!ref.settings?.atelierFlowResultTaskId||ref.settings.atelierFlowResultTaskId===refAsset));
  return source?.settings.flowResultReceipt;
}
async function In(e){`);
  replace(runner, 'else It.push(await Ts(xt,{assetId:Ct?.assetId,nodes:r}))}return It},Gt=',
    `else{
  const blob=await Ts(xt,{assetId:Ct?.assetId,nodes:r});
  const receipt=!ce&&ut==="image"?findFlowReferenceReceipt(xt,Ct?.assetId,n.id,r,l):void 0;
  It.push(receipt?{blob,receipt}:blob);
}}return It},Gt=`);
  replace(runner, 'n.settings?.harnessImageHistoryId&&h(It=>It.map(xt=>xt.id===Ke?{...xt,flowResultReceipt:wt}:xt))',
    '(ut==="image"||n.settings?.harnessImageHistoryId)&&h(It=>It.map(xt=>xt.id===Ke?{...xt,flowResultReceipt:wt}:xt))');
  replace(runner, '{...It,atelierFlowResultTaskId:Ke}', '{...It,atelierFlowResultTaskId:Ke,atelierFlowReference:_t}');
  replace(runner, '...patch.settings,atelierFlowResultTaskId:flowTaskId}',
    '...patch.settings,atelierFlowResultTaskId:flowTaskId,atelierFlowReference:j.atelierFlowReference}');

  const flow = assetRecord('flowWebGeneration--Zwx2_ml.js');
  replace(flow, 'savedId, previousMediaId })', 'savedId, previousMediaId, referenceMediaId })');
  replace(flow, 'files: [], chunks: [], submitted: false', 'files: [], referenceIds: [], imageUploads: new Set(), chunks: [], submitted: false');
  replace(flow, "const file = new File(state.chunks, name, { type: mime }); state.chunks = []; state.files.push(file);",
    "const file = new File(state.chunks, name, { type: mime }); state.chunks = []; state.files.push(file); state.referenceIds.push(referenceMediaId);");
  replace(flow, 'if (state.files.length) {\n            const transfer = new DataTransfer();',
    'if (kind !== "image" && state.files.length) {\n            const transfer = new DataTransfer();');
  replace(flow, "    if (action === 'attach') {\n        const fileName",
    `    const ingredientSelector = 'flow-ingredient-chip,flow-media-chip';
    const imageReferenceCount = () => [...box.querySelectorAll(ingredientSelector)]
        .filter(chip => !chip.parentElement?.closest(ingredientSelector)).length;
    if (action === 'attach' && kind === 'image') {
        const file = state.files[index];
        if (!file) return {error:'找不到本次图片参考素材。'};
        const count = imageReferenceCount();
        if (count === index + 1) return {ok:true};
        if (count !== index) return {error:'Flow 图片参考数量已变化，请检查网页草稿。'};

        const savedMediaId = state.referenceIds[index];
        const fileKey = value => norm(value).toLowerCase().replace(/[.](?:jpe?g|png|webp|gif|avif|bmp|tiff?)$/i,'');
        const hasName = (item, expected) => [label(item),item.title,
            ...String(item.innerText||'').split(String.fromCharCode(10))].some(value => fileKey(value) === expected);
        const imageTiles = tiles().filter(tile => tile.querySelector('flow-image-tile'));
        const sourceTile = savedMediaId && imageTiles.find(tile => mediaId(tile,tileMedia(tile)) === savedMediaId);
        const titleKey = sourceTile ? fileKey(label(sourceTile)) : '';
        const uniqueTitle = titleKey && imageTiles.filter(tile => fileKey(label(tile)) === titleKey).length === 1 ? titleKey : '';
        const hasMediaId = item => {
            if (!savedMediaId) return false;
            return [item,...item.querySelectorAll('[data-media-id],[data-asset-id],img')].some(element => {
                if (element.getAttribute('data-media-id') === savedMediaId || element.getAttribute('data-asset-id') === savedMediaId) return true;
                try {
                    const url = new URL(element.currentSrc || element.src || '',location.href);
                    return [...url.searchParams.values(),...url.pathname.split('/')].includes(savedMediaId);
                } catch { return false; }
            });
        };
        const items = () => [...document.querySelectorAll('.cdk-overlay-pane button.asset-item')];
        const addTrigger = () => box.querySelector('flow-add-menu button');
        const chooseUnique = (list, matches) => {
            const found = list.filter(matches);
            return found.length === 1 ? found[0] : null;
        };
        const attached = () => imageReferenceCount() === index + 1;
        const matchingItem = () => {
            const available = items();
            return chooseUnique(available,hasMediaId)
                || (uniqueTitle && chooseUnique(available,item => hasName(item,uniqueTitle)))
                || (state.imageUploads.has(index) && chooseUnique(available,item => hasName(item,fileKey(file.name))));
        };
        // Try the exact Flow media before re-uploading a result from this project.
        if (savedMediaId && !state.imageUploads.has(index)) {
            if (!items().length) addTrigger()?.click();
            const existing = await until(matchingItem);
            if (!existing && !attached()) {
                const openPicker = items()[0]?.closest('.cdk-overlay-pane');
                if (openPicker) document.querySelector('.cdk-overlay-backdrop')?.click();
            }
        }
        if (!matchingItem() && !state.imageUploads.has(index) && !attached()) {
            state.imageUploads.add(index);
            const transfer = new DataTransfer();
            transfer.items.add(file);
            for (const type of ['dragenter','dragover','drop'])
                editor.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,composed:true,dataTransfer:transfer}));
            if (await until(attached)) return {ok:true};
        }
        if (attached()) return {ok:true};
        if (!items().length) addTrigger()?.click();
        const item = await until(matchingItem);
        if (!item) return {waiting:true,pending:'image-picker'};
        if (!item.classList.contains('asset-item-active')) item.click();
        const add = await until(() => {
            if (attached()) return true;
            const active = matchingItem();
            const confirm = active?.closest('.cdk-overlay-pane')?.querySelector('button.detail-add-to-prompt-btn')
                || document.querySelector('.cdk-overlay-pane button.detail-add-to-prompt-btn');
            return active?.classList.contains('asset-item-active') && confirm && !confirm.disabled ? confirm : undefined;
        });
        if (add && add !== true) add.click();
        return await until(attached) ? {ok:true} : {waiting:true,pending:'image-confirm'};
    }
    if (action === 'attach') {
        const fileName`);
  replace(flow, ": box.querySelectorAll('flow-ingredient-chip').length === state.files.length;",
    ": (kind === 'image' ? imageReferenceCount() : box.querySelectorAll('flow-ingredient-chip').length) === state.files.length;");
  replace(flow, 'for(const[r,o]of f.entries()){if(!/^(image|video)',
    'for(const[r,input]of f.entries()){const o=input.blob||input,reference=input.receipt;if(!/^(image|video)');
  replace(flow, 'await t("file",{mime:o.type,name:',
    'await t("file",{mime:o.type,referenceMediaId:reference?.project===T?reference.mediaId:void 0,name:');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · Flow 成品回传修复版', 'Atelier 1.2 · Flow 参考图修复版');
  return [app, core, flow, runner, studio];
}

function waitForOriginalFlowProject() {
  const flow = assetRecord('flowWebGeneration--Zwx2_ml.js');
  const begin = flow.contents.indexOf("    if (action === 'begin' && location.href === 'about:blank')");
  const end = flow.contents.indexOf("    const box = document.querySelector('flow-base-prompt-box');", begin);
  if (begin < 0 || end < 0) throw new Error('找不到 Flow 项目地址检查。');
  replace(flow, flow.contents.slice(begin, end), `    const flowOrigin = 'https://flow.google.com';
    const pagePath = location.pathname.endsWith('/') ? location.pathname.slice(0,-1) : location.pathname;
    const expectedPath = project.endsWith('/') ? project.slice(0,-1) : project;
    const isExpectedProject = location.origin === flowOrigin && pagePath === expectedPath;
    const hasNetworkError = ['chrome-error:','edge-error:'].includes(location.protocol) || location.href.startsWith('about:neterror')
        || Boolean(document.querySelector('#main-frame-error .error-code'));
    if (!isExpectedProject || hasNetworkError) {
        if (location.origin === flowOrigin && !isExpectedProject && /^[/]project[/][a-z0-9_-]+$/i.test(pagePath))
            return {error:'Flow 打开了不同的项目。请在内置浏览器选中目标项目后重试。'};
        const pending = hasNetworkError ? 'network'
            : location.origin === 'https://accounts.google.com' ? 'sign-in'
            : location.origin === flowOrigin ? 'home' : 'loading';
        if (action === 'begin') return {waiting:true,pending};
        if (action === 'end') return {ok:true};
        return {error:pending === 'network' ? 'Flow 项目连接中断。' : pending === 'sign-in' ? 'Flow 登录会话需要重新确认。'
            : 'Flow 工作标签已离开原项目。'};
    }
`);
  replace(flow, "if (!editor || !settings || !submit) return {waiting:true};",
    "if (!editor || !settings || !submit) return {waiting:true,pending:'editor'};");
  replace(flow, 'if(f.error)throw new Error(String(f.error));return f};e();let I=!1;for(let n=0;n<120&&!I;n++)e(),I=(await t("begin",{recoverOnly:A})).ok===!0,I||await h(250);if(!I)throw new Error("Flow 项目加载超时，请在内置浏览器检查登录状态。");',
    `if(f?.error)throw new Error(String(f.error));
  if(!f&&n!=="begin")throw new Error("Flow 工作标签没有响应。");
  return f??{waiting:true,pending:"loading"};
};e();
const navigationErrors={
  network:"Flow 项目连接失败，请先确认该项目能在内置浏览器打开。",
  "sign-in":"Flow 工作标签停在 Google 登录页，请在内置浏览器确认登录后再生成。",
  home:"Flow 工作标签停在首页，请在内置浏览器进入目标项目后再生成。",
  editor:"Flow 已打开原项目，但生成面板加载超时，请刷新该项目后重试。",
  loading:"Flow 工作标签加载超时，请确认内置浏览器能打开原项目。",
};
let retriedNavigation=false,openingDeadline=Date.now()+30_000,lastPending="loading";
for(;;){
  e();
  const status=await t("begin",{recoverOnly:A});
  if(status.ok===true)break;
  lastPending=status.pending||"loading";
  if(lastPending==="network"&&!retriedNavigation){
    retriedNavigation=true;
    s("Flow 连接中断，正在重新打开原项目");
    await h(750);
    e();
    await m.navigate(u,_);
    openingDeadline=Date.now()+20_000;
  }
  if(Date.now()>=openingDeadline)throw new Error(navigationErrors[lastPending]||navigationErrors.loading);
  await h(250);
}`);

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · Flow 参考图修复版', 'Atelier 1.2 · Flow 连接修复版');
  return [flow, studio];
}

function addSketchFidelityControls() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const panelSource = readFileSync(new URL('design-panel.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  function block(text, start, end) {
    const first = text.indexOf(start);
    const last = first < 0 ? -1 : text.indexOf(end, first + start.length);
    if (last < 0) throw new Error('找不到草图渲染代码：' + start);
    return text.slice(first, last);
  }
  const recipeStart = 'const atelierDesignRecipes = {';
  replace(overlay,
    block(overlay.contents, recipeStart, 'function atelierEditableOutputName('),
    block(panelSource, recipeStart, 'function atelierDesignOutput('));
  const promptStart = 'function atelierDesignPrompt(';
  const promptEnd = 'function atelierDesignPalette(';
  replace(overlay, block(overlay.contents, promptStart, promptEnd), block(panelSource, promptStart, promptEnd));
  const modelPickerStart = '  const modelPicker = h(';
  replace(overlay,
    block(overlay.contents, "  const modify = select('修改方式'", modelPickerStart),
    block(panelSource, '  const modifyRecipe = ', modelPickerStart));
  replace(overlay, ' ? view : modify,\n        ...generationSettings,',
    ' ? view : modify,\n        sketchFidelity,\n        ...generationSettings,');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · Flow 连接修复版', 'Atelier 1.2 · 草图保形渲染版');
  return [overlay, studio];
}

function recoverBrowserDisplayAndFlowTimeout() {
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  const start = studio.contents.indexOf('function mee(e){');
  const end = studio.contents.indexOf('function pee(e,t){', start);
  if (start < 0 || end < 0) throw new Error('找不到浏览器遮挡检查。');
  replace(studio, studio.contents.slice(start, end), `function mee(doc,viewport){
  if(!viewport)return false;
  const view=viewport.getBoundingClientRect();
  return Array.from(doc.querySelectorAll(cw)).some(overlay=>{
    if(overlay.contains(viewport)||overlay.tagName==="DIALOG"&&!overlay.hasAttribute("open")||
       overlay.closest('[hidden], [inert], [aria-hidden="true"]'))return false;
    const style=doc.defaultView.getComputedStyle(overlay);
    if(style.visibility!=="visible"||style.opacity==="0"||!overlay.getClientRects().length)return false;
    if(overlay.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})===false)return false;
    const area=overlay.getBoundingClientRect();
    return area.right>view.left&&area.left<view.right&&area.bottom>view.top&&area.top<view.bottom;
  });
}`);
  replace(studio, 'c=null,l="",d;const f=g=>(s=g,i++,a||',
    'c=null,l="",d,recoveryVersion=0,shownVersion=0;const f=(g,resync=false)=>(s=g,resync&&recoveryVersion++,i++,a||');
  replace(studio, 'if(h===i&&(!r&&d!==w.occluded&&(await e.setOcclusion(w.occluded),d=w.occluded),h===i&&b&&w.bounds))',
    'const version=recoveryVersion,forceShow=Boolean(b&&version!==shownVersion);if(h===i&&(!r&&(d!==w.occluded||forceShow)&&(await e.setOcclusion(w.occluded),d=w.occluded),h===i&&b&&w.bounds))');
  replace(studio, 'if(l!==x&&(await e.setBounds(b,y),l=x)', 'if((l!==x||forceShow)&&(await e.setBounds(b,y),l=x)');
  replace(studio, 'c!==b&&(await e.show(b),c=b)}}while',
    '(c!==b||forceShow)&&(await e.show(b),c=b,shownVersion=version)}}while');
  replace(studio, 'const me=m.useCallback(()=>{const Y=C.current.find(Ce=>Ce.id===X.current)',
    'const me=m.useCallback((resync=false)=>{const Y=C.current.find(Ce=>Ce.id===X.current)');
  replace(studio, 'P=b||mee(document),oe=!P&&he?', 'P=b||mee(document,pe),oe=!P&&he?');
  replace(studio, 'ge?.present({id:he,bounds:oe,occluded:P}).catch', 'ge?.present({id:he,bounds:oe,occluded:P},resync).catch');
  replace(studio, 'm.useLayoutEffect(()=>{me()},[S,$,O?.status,me]),m.useEffect(()=>{if(!w||!O?.url',
    `m.useLayoutEffect(()=>{me()},[S,$,O?.status,me]),
m.useEffect(()=>{
  if(!w||!O?.created||!O.url||O.status==="error")return;
  const restore=()=>{if(document.visibilityState!=="hidden")me(true)};
  restore();
  window.addEventListener("focus",restore);
  document.addEventListener("visibilitychange",restore);
  return ()=>{
    window.removeEventListener("focus",restore);
    document.removeEventListener("visibilitychange",restore);
  };
},[w,O?.id,O?.created,O?.status,me]),
m.useEffect(()=>{if(!w||!O?.url`);
  replace(studio, 'Atelier 1.2 · 草图保形渲染版', 'Atelier 1.2 · 浏览器显示修复版');

  const flow = assetRecord('flowWebGeneration--Zwx2_ml.js');
  replace(flow, 'const t=async(n,g={})=>{const f=await m.evaluate(u,', 'const t=async(n,g={})=>{let f;try{f=await m.evaluate(u,');
  replace(flow, 'action:n,...g})})`);if(f?.error)', 'action:n,...g})})`);' + `}catch(error){
  if(!/page evaluation timeout|timed out waiting on channel/i.test(String(error)))throw error;
  if(n==="begin")return {waiting:true,pending:"bridge"};
  const stage={settings:"确认生成设置",chunk:"传送参考素材",file:"传送参考素材",fill:"填写提示词",attach:"添加参考图",submit:"确认提交按钮",recover:"查找已有成品",result:"等待生成结果",download:"下载成品",read:"回传成品"};
  const step=stage[n]||"执行网页操作";
  throw new Error("Flow 后台网页在"+step+"时没有响应。"+(!D&&!A?" 本次生成尚未提交。":""));
}if(f?.error)`);
  replace(flow, '  network:"Flow 项目连接失败，请先确认该项目能在内置浏览器打开。",',
    '  network:"Flow 项目连接失败，请先确认该项目能在内置浏览器打开。",\n  bridge:"Flow 后台网页加载时没有响应，本次生成尚未提交。请先确认项目网页能正常显示。",');
  replace(flow, 'if(lastPending==="network"&&!retriedNavigation){',
    'if((lastPending==="network"||lastPending==="bridge")&&!retriedNavigation){');
  return [studio, flow];
}

function restoreOriginalOutputDelivery() {
  const app = assetRecord('App-sGdcAbM1.js');
  replace(app, 'function finalizeAtelierEditableOutputs(nodes,history){', `function atelierOriginalDataUrl(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error||new Error("原图读取失败"));
    reader.readAsDataURL(blob);
  });
}
function atelierOriginalFileExtension(url){
  const type=String(url).match(/^data:image[/]([a-z0-9+.-]+)/i)?.[1]?.toLowerCase();
  if(type==="jpeg")return "jpg";
  if(type&&["jpg","png","webp","gif","avif","bmp","tiff"].includes(type))return type;
  try{return new URL(url).pathname.split(".").at(-1).match(/^(?:jpe?g|png|webp|gif|avif|bmp|tiff)$/i)?.[0]||"png";}catch{return "png";}
}
async function atelierOriginalImage(node,item,index,allowDirect=true){
  const settings=node?.settings??{};
  const selectedIndex=index??item?.selectedIndices?.[0]??item?.selectedMjImageIndex??0;
  const indexed=node?._previewMjAssetIds?.[selectedIndex]??settings._mjAssetIds?.[selectedIndex]??item?._mjAssetIds?.[selectedIndex];
  const single=selectedIndex===0||(node?.type==="input-image"&&!indexed);
  const id=String(indexed||(single&&(item?._assetId||node?._contentAssetId||settings._localCacheAssetId||settings._contentAssetId||settings._assetId))||"").trim();
  const explicitRemote=(node&&es(node,selectedIndex))||(single&&(settings.editImageCommittedOssRemote||settings.previewOssRemoteUrl||settings._ossRemoteUrl||item?._ossRemoteUrl||item?.originalUrl))||"";
  const remote=typeof explicitRemote==="string"&&/^https?:[/][/]/i.test(explicitRemote)
    &&explicitRemote!==item?.thumbnailUrl&&explicitRemote!==settings._ossThumbnailUrl
    &&!/(?:[/]thumbnails?[/]|[/]preview_)/i.test(explicitRemote)?explicitRemote:"";
  if(id){
    const {readLocalOriginalAssetBlob}=await import("./main-xkQ69z1P.js").then(module=>module.m1);
    const blob=await readLocalOriginalAssetBlob(id,remote,{allowPreviewFallback:false,exactAssetId:true});
    if(blob?.size)return {url:await atelierOriginalDataUrl(blob),assetId:id};
  }
  if(remote)return {url:remote,assetId:id||undefined};
  const raw=item?.url||node?.content||"";
  const isPreview=raw===item?.thumbnailUrl||raw===item?._ossThumbnailUrl||raw===node?.thumbnailUrl
    ||raw===settings._canvasDisplayPreviewUrl||raw===settings.editImageCommittedPreview||settings._useCanvasPreviewDisplay
    ||/(?:^|[/])(?:preview_|thumbnail|thumbs?[/])/i.test(raw);
  if(allowDirect&&!id&&!isPreview&&raw){
    if(Rt.isContentRef(raw)){
      await Rt.init();
      const content=await Rt.get(Rt.extractId(raw));
      if(content)return {url:content};
    }else return {url:raw};
  }
  throw new Error("找不到可读取的原图，发送已停止。");
}
function atelierWithOriginalNode(node,original){
  const settings={...node.settings,mediaType:"image",_useCanvasPreviewDisplay:false,_canvasDisplayPreviewUrl:void 0};
  if(original.assetId)Object.assign(settings,{_assetId:original.assetId,_contentAssetId:original.assetId,_localCacheAssetId:original.assetId});
  if(original.url.startsWith("data:"))Object.assign(settings,{_globalOssUrlOnly:false,_ossRemoteUrl:void 0});
  return {...node,content:original.url,_contentAssetId:original.assetId||node._contentAssetId,settings};
}
function atelierIsImageItem(item){
  return Boolean(item&&item.type!=="video"&&item.type!=="audio"&&item.type!=="file");
}
async function atelierOriginalPreviewItems(item){
  const urls=item.selectedUrls?.length?item.selectedUrls:[item.url];
  return Promise.all(urls.map((url,i)=>atelierOriginalImage(item.sourceNode,{...item,url},item.selectedIndices?.[i]??i)));
}
function atelierBoundCompletedPreviews(nodes,history){
  const pending=new Map(nodes.filter(node=>node.type==="preview"&&node.settings?.atelierEditableOutput?.requiresFlowResult
    &&!node.settings?.atelierFlowResultTaskId&&!node.content).map(node=>[node.id,node]));
  const matches=new Map();
  for(const entry of history){
    const node=pending.get(entry.targetPreviewId);
    if(!node||matches.has(node.id)||entry.type!=="image"||entry.sourceNodeId!==node.settings.atelierEditableOutput.sourceId)continue;
    matches.set(node.id,entry);
  }
  return [...matches.values()].filter(entry=>entry.status==="completed"&&(entry._assetId||entry._ossRemoteUrl||entry.originalUrl));
}
function atelierRestoreBoundPreviews(nodes,history,recovered){
  const byTarget=new Map(atelierBoundCompletedPreviews(nodes,history).map(entry=>[entry.targetPreviewId,entry]));
  let changed=false;
  const prepared=nodes.map(node=>{
    const result=recovered.get(node.id),entry=byTarget.get(node.id);
    if(!result||result.taskId!==entry?.id)return node;
    changed=true;
    return {...node,content:result.media.url,_contentAssetId:result.media.assetId,previewType:"image",isGenerating:false,errorMsg:void 0,settings:{
      ...node.settings,isGenerating:false,_localCacheAssetId:result.media.assetId,
      atelierFlowResultTaskId:entry.id,atelierFlowReference:entry.flowResultReceipt,
    }};
  });
  return changed?finalizeAtelierEditableOutputs(prepared,history):nodes;
}
function finalizeAtelierEditableOutputs(nodes,history){`);
  replace(app, '[currentNodes,t,e,n]),r}function v2e()',
    `[currentNodes,t,e,n]),d.useEffect(()=>{
  const pending=atelierBoundCompletedPreviews(currentNodes,e);
  if(!pending.length)return;
  let cancelled=false;
  Promise.all(pending.map(async entry=>{
    try{return [entry.targetPreviewId,{taskId:entry.id,media:await atelierOriginalImage(null,entry,0,false)}];}
    catch{return null;}
  })).then(results=>{
    if(cancelled)return;
    const recovered=new Map(results.filter(Boolean));
    if(recovered.size)n(nodes=>atelierRestoreBoundPreviews(nodes,e,recovered));
  });
  return ()=>{cancelled=true;};
},[currentNodes,e,n]),r}function v2e()`);

  const inputStart = app.contents.indexOf('Wje=({view:');
  const inputEnd = app.contents.indexOf('function MBe(', inputStart);
  const inputBefore = app.contents.slice(inputStart, inputEnd);
  const input = { contents: inputBefore };
  replace(input, 'if(W?.content){const z=W.content.includes("video")||W.content.includes(".mp4"),',
    'if(W){const z=W.settings?.mediaType==="video"||String(W.content||"").includes("video")||String(W.content||"").includes(".mp4"),');
  replace(input, 'let ee=W.content;if(Rt.isContentRef(ee))', 'let ee=W.content||"";if(Rt.isContentRef(ee))');
  replace(input, 'te=X(W)[0]||J(W)||"",V=re(W),K=!!te||ae(W)||q(V)?"":ue(W)||"",Q=te||V||ee,se=',
    'original=L?await atelierOriginalImage(W):null,te=X(W)[0]||J(W)||"",V=re(W),K=original?"":!!te||ae(W)||q(V)?"":ue(W)||"",Q=original?.url||te||V||ee,se=');
  replace(input, 'seededPreview:se,name:Y,isImage:L,isVideo:z,mimeType:j', 'seededPreview:se,name:Y,isImage:L,isVideo:z,mimeType:original?.url.match(/^data:([^;]+)/)?.[1]||j');
  replace(input, 'console.error("[InputImageContextMenu] 发送到对话失败:",X),l(',
    'console.error("[InputImageContextMenu] 发送到对话失败:",X),w?.(X.message||String(X)),l(');
  replace(input, 'let L=W.content;if(Rt.isContentRef(L))', 'let L=H?W.content:(await atelierOriginalImage(W)).url;if(Rt.isContentRef(L))');
  replace(input, 'const G=W.settings?._assetId;if(G){', 'const G=H?W.settings?._assetId:void 0;if(G){');
  replace(input, 'let j,Y;try{const{OSS_REMOTE_URL_SETTING_KEY:', `if(L==="image"){
  try{const original=await atelierOriginalImage(W);x?.({url:original.url,originalUrl:original.url,name:(W.nodeName||"图片")+"."+atelierOriginalFileExtension(original.url),type:L,assetId:original.assetId});}
  catch(error){w?.(error.message||String(error));}
  _();return;
}let j,Y;try{const{OSS_REMOTE_URL_SETTING_KEY:`);
  replace(input, 'onClick:()=>{B6(O),_()}', 'onClick:async()=>{try{const original=await atelierOriginalImage(O);B6(atelierWithOriginalNode(O,original));}catch(error){w?.(error.message||String(error));}_()}');
  replace(input, 'onClick:()=>{O&&C({kind:"nodes",nodes:[O]}),_()}',
    'onClick:async()=>{try{if(O){const selected=H||O.settings?.mediaType==="audio"?O:atelierWithOriginalNode(O,await atelierOriginalImage(O));C({kind:"nodes",nodes:[selected]});}}catch(error){w?.(error.message||String(error));}_()}');
  replace(app, inputBefore, input.contents);

  const previewStart = app.contents.indexOf('Hje=({documentSession:');
  const previewEnd = app.contents.indexOf('Vje=({', previewStart);
  const previewBefore = app.contents.slice(previewStart, previewEnd);
  const preview = { contents: previewBefore };
  replace(preview, 'const Re=await ye({sourceUrl:be,assetId:He,', 'const original=atelierIsImageItem(K)?(await atelierOriginalPreviewItems(K))[0]:null;const Re=await ye({sourceUrl:original?.url||be,assetId:original?void 0:He,');
  replace(preview, 'console.error("[PreviewContextMenu] 发送到对话失败:",ye),', 'console.error("[PreviewContextMenu] 发送到对话失败:",ye),I?.(ye.message||String(ye)),');
  replace(preview, 'const se=G(),ie=K.sourceNode,', `if(atelierIsImageItem(K)){
  const originals=await atelierOriginalPreviewItems(K);
  await AI(await Promise.all(originals.map(async(original,index)=>({
    url:/^https?:[/][/]/i.test(original.url)&&!original.assetId?original.url:await L(original.url),
    name:"Preview-"+Date.now()+"-"+(index+1)+"."+atelierOriginalFileExtension(original.url),annotation:(G()||K.prompt||"").trim()||void 0,
  }))));
  E("已发送 "+originals.length+" 个原图到 Eagle");ae();return;
}const se=G(),ie=K.sourceNode,`);
  replace(preview, 'J=async K=>{const Q=K.sourceNode,',
    'J=async K=>{if(atelierIsImageItem(K))return (await atelierOriginalPreviewItems(K))[0].url;const Q=K.sourceNode,');
  replace(preview, 'const Q=K.type==="video"?"video":K.type==="audio"?"audio":"image",se=Q==="video"?"mp4":Q==="audio"?"mp3":"png",ie=Q==="image"&&await J(K)||K.url;',
    `let original;try{if(atelierIsImageItem(K))original=(await atelierOriginalPreviewItems(K))[0];}catch(error){I?.(error.message||String(error));ae();return;}
const Q=K.type==="video"?"video":K.type==="audio"?"audio":"image",se=Q==="video"?"mp4":Q==="audio"?"mp3":atelierOriginalFileExtension(original?.url),ie=original?.url||K.url;`);
  replace(preview, 'type:Q,assetId:nd(K.sourceNode)}),ae()};return m.jsxs',
    'type:Q,assetId:original?.assetId||nd(K.sourceNode)}),ae()};return m.jsxs');
  replace(preview, 'onClick:()=>{const K=t.item;K&&A({kind:"preview",...K,assetId:K._assetId}),ae()}',
    `onClick:async()=>{const K=t.item;try{if(K){const original=atelierIsImageItem(K)?await atelierOriginalPreviewItems(K):null;
  A(original?{kind:"preview",...K,url:original[0].url,originalUrl:original[0].url,selectedUrls:original.map(media=>media.url),assetId:original[0].assetId}:{kind:"preview",...K,assetId:K._assetId});}
}catch(error){I?.(error.message||String(error));}ae()}`);
  replace(preview, 'let xe=K.selectedUrls||[K.url];const be=xe.length;',
    `if(atelierIsImageItem(K)){
  try{
    const originals=await atelierOriginalPreviewItems(K);
    const columns=Math.ceil(Math.sqrt(originals.length)),left=Q?Q.x+Q.width+20:i.x+100,top=Q?Q.y:i.y+100;
    const created=originals.map((media,index)=>atelierWithOriginalNode({id:g(),type:"input-image",x:left+index%columns*330,y:top+Math.floor(index/columns)*330,width:250,height:250,prompt:"",nodeName:Q?.nodeName||"图片"},media));
    f(nodes=>[...nodes,...created]);
  }catch(error){I?.(error.message||String(error));}
  ae();return;
}let xe=K.selectedUrls||[K.url];const be=xe.length;`);
  replace(app, previewBefore, preview.contents);

  const historyStart = app.contents.indexOf('Vje=({onRememberResult:');
  const historyEnd = app.contents.indexOf('Wje=({', historyStart);
  const historyBefore = app.contents.slice(historyStart, historyEnd);
  const historyMenu = { contents: historyBefore };
  replace(historyMenu, 'const F=t.item;if(!F)return;const H=String(F._assetId||F.id||"").trim()||void 0,U=String(F.url||"").trim();',
    `const F=t.item;if(!F)return;let original;
if(F.type==="image")try{original=await atelierOriginalImage(null,F);}catch(error){v?.(error.message||String(error));I();return;}
const H=original?void 0:String(F._assetId||F.id||"").trim()||void 0,U=String(original?.url||F.url||"").trim();`);
  replace(historyMenu, 'const $=[];if(F.mjImages&&F.mjImages.length>0)',
    `if(F.type==="image"){
  const images=F.mjImages?.length||1;
  const originals=await Promise.all(Array.from({length:images},(_,index)=>atelierOriginalImage(null,{...F,url:F.mjImages?.[index]||F.url},index)));
  await AI(await Promise.all(originals.map(async(media,index)=>({url:await R(media.url,void 0),name:"Generated-"+F.id+"-"+(index+1)+"."+atelierOriginalFileExtension(media.url),annotation:(F.prompt||F.positivePrompt||"").trim()||void 0}))));
  y("已发送 "+images+" 个原图到 Eagle");I();return;
}const $=[];if(F.mjImages&&F.mjImages.length>0)`);
  replace(historyMenu, 'const H=await N(F);if(!H)return;',
    'let H;try{H=F.type==="image"?(await atelierOriginalImage(null,F)).url:await N(F);}catch(error){v?.(error.message||String(error));I();return;}if(!H)return;');
  replace(historyMenu, 'onClick:()=>{$6(t.item),I()}',
    'onClick:async()=>{try{const item=t.item,original=await atelierOriginalImage(null,item);$6({...item,url:original.url,originalUrl:original.url});}catch(error){v?.(error.message||String(error));}I()}');
  replace(app, historyBefore, historyMenu.contents);
  app.contents += '\nexport { atelierOriginalImage };\n';

  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  core.contents += '\nimport { atelierOriginalImage } from "./App-sGdcAbM1.js";\n';
  replace(core, 'Ht=async()=>{const l=Q.begin();if(l.valid())try{',
    `atelierPreviewOriginals=async()=>{
  const thumbnails=yt?ue:[de];
  return Promise.all(thumbnails.map((url,index)=>atelierOriginalImage(e,{url},yt?index:Fn)));
},Ht=async()=>{const l=Q.begin();if(l.valid())try{
  if(!st&&!Zt){
    const originals=await atelierPreviewOriginals();
    if(!l.valid())return;
    await Gd({node:e,isMultiImage:yt,referencedPreviewIndex:Fn,previewMjImages:originals.map(item=>item.url),allPreviewImages:originals.map(item=>item.url),primaryPreviewUrl:originals[yt?Math.min(Fn,originals.length-1):0]?.url,generateId:_},l);
    return;
  }`);
  replace(core, 'primaryPreviewUrl:de,upstreamGen:d,generateId:_},l)}finally{l.finish()}},vo=',
    'primaryPreviewUrl:de,upstreamGen:d,generateId:_},l)}catch(error){if(l.valid())console.warn(error);}finally{l.finish()}},vo=');
  replace(core, 'const l=Q.begin();if(!l.valid())return;const x=A.filter(b=>b.from===e.id)',
    `const l=Q.begin();if(!l.valid())return;
let originals;
try{originals=!st&&!Zt?await atelierPreviewOriginals():null;}catch(error){if(l.valid())console.warn(error);l.finish();return;}
if(!l.valid()){l.finish();return;}
const x=A.filter(b=>b.from===e.id)`);
  replace(core, 'await $d({targetId:b,primaryUrl:de,images:ue,isMultiImage:yt}',
    'await $d({targetId:b,primaryUrl:originals?.[yt?Math.min(Fn,originals.length-1):0]?.url||de,images:originals?originals.map(item=>item.url):ue,isMultiImage:yt}');
  replace(core, 'try{await Fd({primaryPreviewUrl:de,assetId:x,isAudio:!!Zt,isVideo:!!st,generateId:_},{valid:l.valid,setChatFiles:g,setIsChatOpen:w})}finally{l.finish()}',
    'try{const original=!st&&!Zt?await atelierOriginalImage(e,{url:de},Fn):null;if(l.valid())await Fd({primaryPreviewUrl:original?.url||de,assetId:original?void 0:x,isAudio:!!Zt,isVideo:!!st,generateId:_},{valid:l.valid,setChatFiles:g,setIsChatOpen:w})}catch(error){if(l.valid())console.warn(error);}finally{l.finish()}');

  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const placementStart = overlay.contents.indexOf('function atelierDesignOutput(');
  const placementEnd = overlay.contents.indexOf('function atelierDesignValue(', placementStart);
  replace(overlay, overlay.contents.slice(placementStart, placementEnd), `import{bm as atelierNativeImageCardSize}from"./main-xkQ69z1P.js";
function atelierDesignOutput(source, nodes, count, requestedRatio) {
  const [ratioWidth,ratioHeight]=String(requestedRatio||"").split(":").map(Number);
  const card=atelierNativeImageCardSize(ratioWidth,ratioHeight);
  const columns=count>4?3:Math.min(count,2);
  const stepX=card.width+48,stepY=card.height+48;
  const width=columns*stepX,height=Math.ceil(count/columns)*stepY;
  const y=source.y;
  let x=source.x+source.width+80;
  const neighbors=nodes.filter(node=>node.y<y+height&&node.y+node.height>y).sort((left,right)=>left.x-right.x);
  for(const node of neighbors){
    if(node.x>=x+width)break;
    if(node.x+node.width+42>x)x=node.x+node.width+42;
  }
  return {x,y,columns,stepX,stepY,card};
}
function atelierDesignTile(layout,index){
  return {x:layout.x+index%layout.columns*layout.stepX,y:layout.y+Math.floor(index/layout.columns)*layout.stepY};
}

`);
  replace(overlay, 'atelierDesignOutput(me,O,qe),requiresFlowResult:', 'atelierDesignOutput(me,O,qe,we.ratio),requiresFlowResult:');
  replace(overlay, 'V.width=designPlacement?.size??400,V.height=designPlacement?.size??400',
    'V.width=designPlacement?.card.width??400,V.height=designPlacement?.card.height??400');
  replace(overlay, 'w.width=design.size;w.height=design.size;', 'w.width=design.card.width;w.height=design.card.height;');

  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · 浏览器显示修复版', 'Atelier 1.2 · 原图回传修复版');
  return [app, core, overlay, studio];
}

function enableDesignReferenceSorting() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const source = readFileSync(new URL('design-panel.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const stripStart = source.indexOf('function AtelierDesignReferenceStrip(');
  const panelStart = source.indexOf('function AtelierDesignPanel(', stripStart);
  const oldStripStart = overlay.contents.indexOf("  const referenceStrip = refs.length ? h('div', {");
  const oldStripEnd = overlay.contents.indexOf('\n\n  const xy =', oldStripStart);
  if ([stripStart, panelStart, oldStripStart, oldStripEnd].some(index => index < 0)) {
    throw new Error('找不到设计节点参考图组件。');
  }
  const panel = source.slice(panelStart);
  const newStripStart = panel.indexOf('  function reorderReferences(');
  const newStripEnd = panel.indexOf('\n\n  const xy =', newStripStart);
  if (newStripStart < 0 || newStripEnd < 0) throw new Error('找不到参考图排序组件入口。');
  replace(overlay, overlay.contents.slice(oldStripStart, oldStripEnd), panel.slice(newStripStart, newStripEnd));
  replace(overlay, 'function AtelierDesignPanel({', source.slice(stripStart, panelStart) + 'function AtelierDesignPanel({');
  const css = readFileSync(new URL('design-panel.css', import.meta.url), 'utf8');
  const sortStyles = css.split(/\r?\n/).filter(line => line.startsWith('.ad-ref-sort')).join('\n');
  if (!sortStyles) throw new Error('找不到参考图排序样式。');
  replace(overlay, '\\n.ad-field { display:', '\\n' + JSON.stringify(sortStyles).slice(1, -1) + '\\n.ad-field { display:');
  return overlay;
}

function useOriginalSmartEditImages() {
  const toolbar = assetRecord('openFromToolbar-wFCHaJWx.js');
  replace(toolbar, 'import{Y as l}from"./App-sGdcAbM1.js";',
    'import{Y as l,atelierOriginalImage}from"./App-sGdcAbM1.js";');
  const openStart = toolbar.contents.indexOf('function w(e){');
  const openEnd = toolbar.contents.indexOf('export{w as o};', openStart);
  if (openStart < 0 || openEnd < 0) throw new Error('找不到智能改图入口。');
  replace(toolbar, toolbar.contents.slice(openStart, openEnd), `async function w(e) {
  const document = l();
  const nodes = document?.getNodes() ?? [];
  const node = nodes.find(candidate => candidate.id === e.id) ?? e;
  if (!h(node)) {
    a('error', '请选中一张图片后再打开智能改图');
    return;
  }
  try {
    const selected = node.selectedPreviewImage;
    const selectedIndex = typeof selected === 'string' ? node.previewMjImages?.indexOf(selected) : -1;
    const original = await atelierOriginalImage(node, selected ? { url: selected } : undefined,
      selectedIndex >= 0 ? selectedIndex : undefined);
    if (document && (l() !== document || !document.getNodes().some(candidate => candidate.id === node.id))) return;
    g({
      nodeId: node.id, imageUrl: original.url, title: String(node.nodeName || '图片'),
      width: Math.max(1, Number(node.width) || 1), height: Math.max(1, Number(node.height) || 1),
    });
  } catch {
    a('error', '智能改图无法读取这张图片的原图。请恢复素材缓存，或重新导入原图后再标注。');
  }
}
`);
  const unusedStart = toolbar.contents.indexOf('function S(e){');
  const unusedEnd = toolbar.contents.indexOf('async function w(e)', unusedStart);
  if (unusedStart < 0 || unusedEnd < 0) throw new Error('找不到智能改图旧的预览选择代码。');
  replace(toolbar, toolbar.contents.slice(unusedStart, unusedEnd), '');
  replace(toolbar, 'import{cF as m,cG as u,cH as f,bB as c}from"./main-xkQ69z1P.js";', '');
  const oldUrlHelper = toolbar.contents.match(/function n\(\.\.\.e\)\{.*?(?=function h\(e\))/)?.[0];
  if (!oldUrlHelper) throw new Error('找不到智能改图旧的地址选择代码。');
  replace(toolbar, oldUrlHelper, '');

  const save = assetRecord('imageAnnotationSave-DZfv-YZx.js');
  replace(save, 'n={...c};return e&&', 'n={...c,_atelierAnnotationOriginalRef:r};return e&&');
  replace(save, 'content:e?.durableContent||e?.previewUrl||r', 'content:e?.durableContent||r');

  const media = assetRecord('agentAliyunOssMedia-CmkQKI_P.js');
  const errorStart = 'throw new Error("本地参考图读取失败：未找到满足最小边长 300px 的原图。';
  replace(media, errorStart, `const annotation = [t.sourceNode, ...t.nodes || []].find(node =>
    node?.type === "input-image" && node.settings?.imageAnnotationSourceNodeId
    && a.isContentRef(node.settings._atelierAnnotationOriginalRef || "")
    && x(node).some(assetId => m.includes(assetId)));
  if (annotation) {
    try { return await fe(annotation.settings._atelierAnnotationOriginalRef, {}); } catch {}
  }
  ` + errorStart);
  return [toolbar, save, media];
}

function enableFlowNanoBanana3(flow) {
  const models = assetRecord('api.manager-BKKOAkTC.js');
  replace(models, 'U_=[{id:PE,label:"Nano Banana 2.1"},',
    'U_=[{id:"flow-web:image-nano-banana-3",label:"Nano Banana 3"},{id:PE,label:"Nano Banana 2.1"},');

  const start = flow.contents.indexOf('            const modelButton = () => button(pane(), /选择模型系列');
  const end = flow.contents.indexOf('            const matchesRatio =', start);
  if (start < 0 || end < 0) throw new Error('找不到 Flow 图片模型选择逻辑。');
  replace(flow, flow.contents.slice(start, end), `            const trigger = await until(imageModelButton);
            if (!trigger) return {error:'找不到 Flow 的图片模型选项。'};
            const expectedModel = image.model.toLowerCase();
            if (imageModelName(trigger) !== expectedModel) {
                if (trigger.getAttribute('aria-expanded') !== 'true') trigger.click();
                const option = await until(() => [...document.querySelectorAll(
                    '.cdk-overlay-pane [role=menuitem], .cdk-overlay-pane [role=menuitemradio], .cdk-overlay-pane [role=option]'
                )].find(element => element.getClientRects().length && imageModelName(element) === expectedModel));
                if (!option || option.matches(':disabled,[aria-disabled=true]'))
                    return {error:'Flow 未提供所选模型：' + image.model};
                option.click();
                if (!await until(() => imageModelName(imageModelButton()) === expectedModel))
                    return {error:'Flow 未确认模型选择：' + image.model};
            }
`);
  replace(flow, "        const pane = () => mode()?.closest('.cdk-overlay-pane');", `        const pane = () => mode()?.closest('.cdk-overlay-pane');
        const imageModelButton = () => button(pane(), /选择模型系列|選擇模型系列|select model family|Nano Banana/i);
        const imageModelName = element => [label(element), element?.innerText]
            .map(text => norm(text).match(/Nano Banana (?:3(?![.0-9])|2[.]1|2 Lite|Pro)(?![A-Za-z0-9])/i)?.[0]?.toLowerCase())
            .find(Boolean);`);
  replace(flow, "        settings.click();\n        return { ok: true };",
    `        if (image && imageModelName(imageModelButton()) !== image.model.toLowerCase())
            return {error:'Flow 网页未保留所选模型：' + image.model};
        settings.click();
        return { ok: true };`);
  return models;
}

function fixFlowSubmission(flow) {
  const start = flow.contents.indexOf("    if (action === 'submit') {");
  const end = flow.contents.indexOf("    if (action === 'result') {", start);
  if (start < 0 || end < 0) throw new Error('找不到 Flow 生成提交逻辑。');
  replace(flow, flow.contents.slice(start, end), `    if (action === 'submit') {
        if (state.submitted) return {error:'本次请求已尝试提交，请在原项目核对生成记录。'};
        if (!submit || text() !== norm(prompt)) return {error:'Flow 草稿已变化，任务未提交。'};
        const ready = () => {
            const referencesReady = state.slots
                ? frameTriggers().length === 2 && ['start','end'].every(slot => isFilledFrame(slot) === state.slots.includes(slot))
                : (kind === 'image' ? imageReferenceCount() : box.querySelectorAll('flow-ingredient-chip').length) === state.files.length;
            return referencesReady && !submit.matches(':disabled,[aria-disabled=true]') &&
                !box.querySelector('[role=progressbar],mat-spinner,mat-progress-spinner');
        };
        if (!ready()) return {waiting:true};
        submit.focus({preventScroll:true});
        if (document.activeElement !== submit) return {waiting:true};
        state.before = new Set([previousMediaId, ...tiles().map(tile => mediaId(tile,tileMedia(tile)))].filter(Boolean));
        state.oldTiles = new WeakSet(tiles());
        state.excluded = new Set();
        state.submitted = true;
        state.sentAt = Date.now();
        if (kind === 'image') {
            state.onSubmitClick = event => {
                if (!event.composedPath().includes(submit)) return;
                if (!state.activated && event.isTrusted && box.isConnected && text() === norm(prompt) && ready()) {
                    state.activated = true;
                    return;
                }
                event.preventDefault();
                event.stopImmediatePropagation();
            };
            document.addEventListener('click', state.onSubmitClick, true);
        } else {
            state.files = [];
        }
        return {ok:true};
    }
    if (action === 'submissionStatus') {
        const alert = [...document.querySelectorAll('mat-snack-bar-container,[role=alert]')]
            .find(el => /失败|出错|错误|额度不足|failed|error|quota|unable to generate/i.test(el.innerText));
        if (alert) return {error:'Flow 提示：' + alert.innerText.trim().slice(0,200)};
        if (!state.activated) return {waiting:true};
        state.files = [];
        return {ok:true};
    }
`);
  replace(flow, "if (action === 'end') { delete window.__atelierFlowJob; return { ok: true }; }",
    `if (action === 'end') {
        if (state.onSubmitClick) document.removeEventListener('click', state.onSubmitClick, true);
        delete window.__atelierFlowJob;
        return {ok:true};
    }`);
  replace(flow, '(await t("submit",{prompt:l,previousMediaId:previous?.project===T?previous.mediaId:void 0})).ok===!0?(e(),D=!0,await m.press(u,"Enter")):await h(600)',
    `const payload={prompt:l,previousMediaId:previous?.project===T?previous.mediaId:void 0};
  if(!(await t("submit",payload)).ok){await h(600);continue;}
  e();
  D=!0;
  if(a==="image"){
    s("正在后台提交 Flow 图片生成");
    await m.press(u,"Space");
    const activationDeadline=Date.now()+5_000;
    for(;;){
      e();
      if((await t("submissionStatus")).ok)break;
      if(Date.now()>=activationDeadline)throw new Error("Flow 生成按钮没有收到后台确认，本次没有自动重试。");
      await h(250);
    }
  }else{
    await m.press(u,"Enter");
  }`);
  replace(flow,
    "if (Date.now()-state.sentAt > 35_000 && text() === norm(prompt) && !tiles().some(t => !state.oldTiles.has(t)))",
    "if (Date.now()-state.sentAt > (kind === 'image' ? 90_000 : 35_000) && text() === norm(prompt) && !tiles().some(t => !state.oldTiles.has(t)))");
  replace(flow, "Flow 尚未确认提交，提示框仍保留原草稿。请检查网页提示。",
    "Flow 仍保留本次草稿，尚未确认生成任务。");
}


function boundFlowPageCommands(flow) {
  const start = 'const t=async(n,g={})=>{let f;try{f=await m.evaluate(u,';
  const end = 'if(f?.error)throw new Error(String(f.error));';
  const from = flow.contents.indexOf(start);
  const to = flow.contents.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error('找不到 Flow 网页指令传输逻辑。');
  replace(flow, flow.contents.slice(from, to), `const encodePageCommand=new TextEncoder();
const pageCommandLimit=60*1024;
const pageCommand=(action,args)=>"("+W+")("+JSON.stringify({job:M,project:T,kind:a,action,...args})+")";
const commandBytes=command=>encodePageCommand.encode(command).byteLength;
// Each three raw bytes use four Base64 bytes. Include the full page script and request fields.
const referenceChunkBytes=Math.min(48*1024, 3*Math.floor(
  (pageCommandLimit-commandBytes(pageCommand("chunk",{data:""})))/4));
const stage={settings:"确认生成设置",submissionStatus:"确认网页已接收操作",chunk:"传送参考素材",file:"传送参考素材",fill:"填写提示词",attach:"添加参考图",submit:"确认提交按钮",recover:"查找已有成品",result:"等待生成结果",download:"下载成品",read:"回传成品"};
const t=async(n,g={})=>{
  const js=pageCommand(n,g);
  const step=stage[n]||"执行网页操作";
  const submissionStatus=!D&&!A?" 本次生成尚未提交。":"";
  const sizeError=()=>new Error("Flow 在"+step+"时超过内置浏览器单次传输上限。"+submissionStatus);
  if(commandBytes(js)>pageCommandLimit)throw sizeError();
  let f;
  try{f=await m.evaluate(u,js);}catch(error){
    if(/页面操作超过大小限制/.test(String(error)))throw sizeError();
    if(!/page evaluation timeout|timed out waiting on channel/i.test(String(error)))throw error;
    if(n==="begin")return {waiting:true,pending:"bridge"};
    throw new Error("Flow 后台网页在"+step+"时没有响应。"+submissionStatus);
  }
  `);
  replace(flow, 's("正在发送提示词和参考素材");const f=await w();',
    's("正在发送提示词和参考素材");if(referenceChunkBytes<3)throw new Error("Flow 网页脚本超过传输上限，本次生成尚未提交。");const f=await w();');
  replace(flow, 'for(let b=0;b<o.size;b+=48*1024){e();const p=new Uint8Array(await o.slice(b,b+48*1024).arrayBuffer());',
    'for(let b=0;b<o.size;b+=referenceChunkBytes){e();const p=new Uint8Array(await o.slice(b,b+referenceChunkBytes).arrayBuffer());');
}

function useFlowUploadControl() {
  const flow = assetRecord('flowWebGeneration--Zwx2_ml.js');
  const ratioStart = flow.contents.indexOf('            const ratio = () => [...pane()?.querySelectorAll');
  const ratioEnd = flow.contents.indexOf('\n        }\n        if (video && !state.parametersSet)', ratioStart);
  if (ratioStart < 0 || ratioEnd < 0) throw new Error('找不到 Flow 图片比例选择逻辑。');
  replace(flow, flow.contents.slice(ratioStart, ratioEnd), `            const matchesRatio = (element, expected) => [label(element), element?.innerText].some(text =>
                (text?.replaceAll('：', ':').match(/[0-9]+ *: *[0-9]+/g) || [])
                    .some(value => value.replaceAll(' ', '') === expected));
            const ratioTrigger = () => button(pane(), /宽高比|寬高比|aspect ratio/i);
            const inlineRatio = () => [...pane()?.querySelectorAll('button[role=radio]') || []]
                .find(element => matchesRatio(element, image.ratio));
            const control = await until(() => ratioTrigger() || inlineRatio());
            if (!control) return {error:'Flow 找不到图片比例控件：' + image.ratio};
            const ratioMenu = ratioTrigger();
            if (ratioMenu && !matchesRatio(ratioMenu, image.ratio)) {
                if (ratioMenu.getAttribute('aria-expanded') !== 'true') ratioMenu.click();
                const option = await until(() => [...document.querySelectorAll('.cdk-overlay-pane [role=menuitemradio]')]
                    .find(element => element.getClientRects().length && matchesRatio(element, image.ratio)));
                if (!option || option.matches(':disabled,[aria-disabled=true]'))
                    return {error:'Flow 未提供所选图片比例：' + image.ratio};
                option.click();
            }
            if (!ratioMenu && !selected(control)) control.click();
            const ratioConfirmed = await until(() => ratioMenu
                ? matchesRatio(ratioTrigger(), image.ratio) : selected(inlineRatio()));
            if (!ratioConfirmed) return {error:'Flow 未确认图片比例：' + image.ratio};`);
  replace(flow, 'const hasName = (item, expected) => [label(item),item.title,',
    'const hasName = (item, expected) => [label(item),item.title,item.getAttribute("data-file-name"),...Array.from(item.querySelectorAll("img"),img=>img.alt),');
  replace(flow, 'const hasMediaId = item => {\n            if (!savedMediaId) return false;',
    'const hasMediaId = (item, id=savedMediaId) => {\n            if (!id) return false;');
  replace(flow, "element.getAttribute('data-media-id') === savedMediaId || element.getAttribute('data-asset-id') === savedMediaId",
    "element.getAttribute('data-media-id') === id || element.getAttribute('data-asset-id') === id");
  replace(flow, ".includes(savedMediaId);\n                } catch", ".includes(id);\n                } catch");
  replace(flow, 'const available = items();\n            return chooseUnique(available,hasMediaId)',
    `const available = items();
            const uploadedTile=state.imageUploads.has(index)
                ? chooseUnique(tiles().filter(tile=>tileMedia(tile)),tile=>hasName(tile,fileKey(file.name))) : null;
            const uploadedId=uploadedTile&&mediaId(uploadedTile,tileMedia(uploadedTile));
            return chooseUnique(available,item=>hasMediaId(item))
                || (uploadedId && chooseUnique(available,item=>hasMediaId(item,uploadedId)))`);
  const start = flow.contents.indexOf('        // Try the exact Flow media before re-uploading');
  const end = flow.contents.indexOf('        if (attached()) return {ok:true};\n        if (!items().length)', start);
  if (start < 0 || end < 0) throw new Error('找不到 Flow 图片添加逻辑。');
  replace(flow, flow.contents.slice(start, end), `        // Attempt each upload once. Use the project picker for an existing asset first.
        if (!state.imageUploads.has(index)) {
            const picker = () => items()[0]?.closest('.cdk-overlay-pane');
            const uploadInput = root => chooseUnique([...root?.querySelectorAll('input[type=file]')||[]],
                input => !input.disabled && (!input.accept || /image|[.](?:png|jpe?g|webp)/i.test(input.accept)));
            const composerInput=uploadInput(box);
            if ((savedMediaId || !composerInput) && !items().length && !picker()) addTrigger()?.click();
            if (savedMediaId) await until(matchingItem);
            if (!matchingItem() && !attached()) {
                const input=composerInput||await until(()=>uploadInput(picker()));
                const transfer=new DataTransfer();
                transfer.items.add(file);
                state.imageUploads.add(index);
                if (input) {
                    input.files=transfer.files;
                    input.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
                } else {
                    if (picker()) document.querySelector('.cdk-overlay-backdrop')?.click();
                    for (const type of ['dragenter','dragover','drop'])
                        editor.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,composed:true,dataTransfer:transfer}));
                }
                if (await until(attached)) return {ok:true};
            }
        }
`);
  replace(flow, 'for(let r=0;r<f.length;r++)for(;;){if(e(),Date.now()>=d)throw new Error("Flow 未将参考素材加入提示框，请检查网页草稿。");if((await t("attach",{index:r})).ok)break;await h(600)}',
    `for(let r=0;r<f.length;r++){
  let step="";
  const attachmentDeadline=Date.now()+90_000;
  for(;;){
    e();
    if(Date.now()>=attachmentDeadline)throw new Error("Flow 未确认参考图 @"+(r+1)
      +(step==="image-confirm"?" 已加入提示框。":" 已出现在素材选择器中。")+" 本次生成尚未提交。");
    const status=await t("attach",{index:r});
    if(status.ok)break;
    step=status.pending||step;
    await h(600);
  }
}`);
  replace(flow, 'for(;!D;){if(e(),Date.now()>=d)',
    'const submissionDeadline=Date.now()+15_000;for(;!D;){if(e(),Date.now()>=submissionDeadline)');
  replace(flow, 'frameSlots:i?.frames?S:void 0});const d=Date.now()+9e4;for(let r=0;',
    'frameSlots:i?.frames?S:void 0});for(let r=0;');
  const models = enableFlowNanoBanana3(flow);
  fixFlowSubmission(flow);
  boundFlowPageCommands(flow);
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  const pageScriptStart = flow.contents.indexOf('const W=`');
  const pageScriptEnd = flow.contents.indexOf(',q=new Map', pageScriptStart);
  if (pageScriptStart < 0 || pageScriptEnd < 0) throw new Error('找不到 Flow 网页脚本。');
  const pageScript = new Script(flow.contents.slice(pageScriptStart, pageScriptEnd) + '; W').runInNewContext();
  new Script(pageScript, { filename: 'flow-page.js' });

  replace(studio, 'Atelier 1.2 · 原图回传修复版', 'Atelier 1.2 · Flow 后台直出版');
  return [flow, studio, models, enableDesignReferenceSorting(), ...useOriginalSmartEditImages()];
}

function repairDesignOutputDelivery() {
  const core = assetRecord('CoreNodesGroup-Bb3jSNIi.js');
  // The low-detail branch does not include the native progress layer.
  replace(core, 'M==="low"&&!e.isGenerating&&!Qt&&!mt?',
    'M==="low"&&!designOutputPending&&!e.isGenerating&&!Qt&&!mt?');

  const app = assetRecord('App-sGdcAbM1.js');
  replace(app, 'const designPreview=d.useMemo(()=>t.type==="preview"&&u.connections.some',
    'const designPreview=d.useMemo(()=>t.type==="preview"&&(Boolean(t.settings?.atelierEditableOutput)||u.connections.some');
  replace(app, 'node.settings?.atelierDesign)),[t.type,t.id,u.connections,u.nodes]);',
    'node.settings?.atelierDesign))),[t.type,t.id,t.settings?.atelierEditableOutput,u.connections,u.nodes]);');
  replace(app, 'designPreview&&(s.mediaContentInView||s.canvasStrictInView||x)',
    'designPreview&&(s.mediaContentInView||s.canvasStrictInView||o||x)');
  const recoveryStart = app.contents.indexOf('function atelierBoundCompletedPreviews(');
  const recoveryEnd = app.contents.indexOf('function finalizeAtelierEditableOutputs(', recoveryStart);
  if (recoveryStart < 0 || recoveryEnd < 0) throw new Error('找不到设计节点回填逻辑。');
  replace(app, app.contents.slice(recoveryStart, recoveryEnd), `function atelierBoundCompletedPreviews(nodes,history,connections){
  const byId=new Map(nodes.map(node=>[node.id,node]));
  const matches=new Map();
  for(const entry of history){
    const node=byId.get(entry.targetPreviewId);
    if(node?.type!=="preview"||node.content||node.settings?.atelierFlowResultTaskId
      ||matches.has(node.id)||entry.type!=="image"||!entry.sourceNodeId)continue;
    const marker=node.settings?.atelierEditableOutput;
    if(marker){
      if(marker.sourceId!==entry.sourceNodeId)continue;
    }else if(!byId.get(entry.sourceNodeId)?.settings?.atelierDesign
      ||!connections.some(link=>link.from===entry.sourceNodeId&&link.to===node.id))continue;
    matches.set(node.id,entry);
  }
  return [...matches.values()].filter(entry=>entry.status==="completed"&&
    (byId.get(entry.targetPreviewId).settings?.atelierEditableOutput?.requiresFlowResult||entry.flowResultReceipt)&&
    (entry._assetId||entry._ossRemoteUrl||entry.originalUrl||entry.flowResultReceipt?.mediaId));
}
function atelierRestoreBoundPreview(nodes,history,connections,entry,media){
  const match=atelierBoundCompletedPreviews(nodes,history,connections)
    .some(item=>item.id===entry.id&&item.targetPreviewId===entry.targetPreviewId);
  if(!match)return nodes;
  return finalizeAtelierEditableOutputs(nodes.map(node=>node.id!==entry.targetPreviewId?node:{
    ...node,content:media.url,_contentAssetId:media.assetId,previewType:"image",isGenerating:false,errorMsg:void 0,
    settings:{...node.settings,isGenerating:false,_localCacheAssetId:media.assetId,
      atelierFlowResultTaskId:entry.id,atelierFlowReference:entry.flowResultReceipt},
  }),history);
}
async function atelierReadCompletedFlowOriginal(entry,stillPending){
  const assetId=entry._assetId||(!entry._ossRemoteUrl&&!entry.originalUrl&&entry.flowResultReceipt?.mediaId?entry.id:void 0);
  for(const delay of [0,250,1000,2500,5000]){
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    if(!stillPending())return;
    try{return await atelierOriginalImage(null,{...entry,_assetId:assetId},0,false);}
    catch(error){if(delay===5000)console.warn("[Atelier] 回填 Flow 原图失败",entry.id,error);}
  }
}
`);
  replace(app, 'h.node.settings?.atelierEditableOutput?.requiresFlowResult||String(h.node.content||"").trim()',
    'h.node.settings?.atelierEditableOutput?.requiresFlowResult||c.flowResultReceipt&&u.node.settings?.atelierDesign||String(h.node.content||"").trim()');
  const effectStart = app.contents.indexOf('  const pending=atelierBoundCompletedPreviews(currentNodes,e);');
  const effectEnd = app.contents.indexOf(',r}function v2e()', effectStart);
  if (effectStart < 0 || effectEnd < 0) throw new Error('找不到设计节点回填订阅。');
  replace(app, app.contents.slice(effectStart, effectEnd), `  const pending=atelierBoundCompletedPreviews(currentNodes,e,t);
  recovery.current={history:e,connections:t,pending};
  for(const entry of pending){
    const key=JSON.stringify([entry.targetPreviewId,entry.id,entry._assetId,entry._ossRemoteUrl,entry.originalUrl]);
    if(reads.current.has(key))continue;
    const ticket={};
    const active=()=>reads.current.get(key)===ticket&&recovery.current.pending.some(item=>item.id===entry.id&&item.targetPreviewId===entry.targetPreviewId);
    reads.current.set(key,ticket);
    atelierReadCompletedFlowOriginal(entry,active).then(media=>{
      if(media&&active())n(nodes=>{
        const {history,connections}=recovery.current;
        return atelierRestoreBoundPreview(nodes,history,connections,entry,media);
      });
    });
  }
},[currentNodes,t,e,n]),d.useEffect(()=>()=>reads.current.clear(),[])`);
  replace(app, 'o=d.useRef(new Set);return d.useEffect(()=>{const s=Date.now();n(i=>y2e',
    'o=d.useRef(new Set),recovery=d.useRef(null),reads=d.useRef(new Map);return d.useEffect(()=>{const s=Date.now();n(i=>y2e');

  const runner = assetRecord('GenerationRunner-DbbkXEV5.js');
  replace(runner, 'at(j,w.id,!1);return}he(async()=>{const{scheduleHistoryThumbnailSaveFromLocalAsset:u}',
    `at(j,w.id,!1);return}
const atelierDelivered=Je?.[0]&&!Ws(w.id,t)&&e.deliverAtelierFlowOriginal?.(e.resultUrls[0],t);
if(atelierDelivered){
  V(item=>({...item,status:"completed",progress:100,_assetId:t,durationMs:Ca(item,Date.now(),ue)}));
}
he(async()=>{const{scheduleHistoryThumbnailSaveFromLocalAsset:u}`);
  replace(runner, 'onPreviewReady:me,onFinalFailure:()=>{Ue?',
    'onPreviewReady:me,onFinalFailure:()=>{if(atelierDelivered){at(j,w.id,!1);return}Ue?');
  replace(runner, 'updateAllConnectedPreviews:(Rt,wt,It)=>In({node:n,taskId:Ke',
    `deliverAtelierFlowOriginal:!ce&&ut==="image"&&n.settings?.atelierDesign?(url,assetId)=>{
  const targetId=n.settings._autoCreatedPreviewId;
  const target=le.current?.find(node=>node.id===targetId);
  if(!y.isCurrent()||!/^data:image[/]/i.test(url)||!targetId||target?.type!=="preview"||
    target.settings?.atelierEditableOutput?.sourceId!==n.id)return;
  D(targetId,{content:url,previewType:"image",_contentAssetId:assetId,isGenerating:false,errorMsg:void 0,
    settings:{...target.settings,isGenerating:false,error:null,_localCacheAssetId:assetId,
      atelierFlowResultTaskId:Ke,atelierFlowReference:_t}});
  return true;
}:void 0,updateAllConnectedPreviews:(Rt,wt,It)=>In({node:n,taskId:Ke`);
  replace(runner, 'const target=w.find(node=>node.id===h);\n  const flowTaskId=',
    'const target=w.find(node=>node.id===h);\n  if(j?.atelierFlowResultTaskId&&(h!==(t.settings?._autoCreatedPreviewId||m)||target?.type!=="preview"||target.settings?.atelierFlowResultTaskId===j.atelierFlowResultTaskId))continue;\n  const flowTaskId=');
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2 · Flow 后台直出版', 'Atelier 1.2.5 · 生成显示修复版');
  return [app, core, runner, studio];
}

function repairFlowImagePicker() {
  const flow = assetRecord('flowWebGeneration--Zwx2_ml.js');
  const start = flow.contents.indexOf('const W=`');
  const end = flow.contents.indexOf(',q=new Map', start);
  if (start < 0 || end < 0) throw new Error('找不到 Flow 网页脚本。');
  const original = flow.contents.slice(start, end);
  const page = { contents: new Script(original + ';W').runInNewContext() };
  const before = page.contents.indexOf('        const items = () =>', page.contents.indexOf('const savedMediaId'));
  const after = page.contents.indexOf("    if (action === 'attach') {", before);
  if (before < 0 || after < 0) throw new Error('找不到 Flow 图片素材选择器。');
  replace(page, page.contents.slice(before, after), `        const visible = el => !!el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
        const unique = list => list.length === 1 ? list[0] : null;
        const attached = () => imageReferenceCount() === index + 1;
        const itemSelector = '.asset-item,[role=option],[role=gridcell],button[data-asset-id],button[data-media-id]';
        const inputFor = root => {
            const inputs = [...root?.querySelectorAll('input[type=file]') || []].filter(input =>
                !input.disabled && (!input.accept || /image|[.](?:png|jpe?g|webp)/i.test(input.accept)));
            return unique(inputs.filter(input => /image/i.test(input.accept) && !/video/i.test(input.accept))) || unique(inputs);
        };
        const trigger = () => box.querySelector('flow-add-menu button') ||
            button(box, /添加素材|添加参考|加入素材|add (?:media|ingredient|reference|asset)/i);
        const picker = () => {
            const panes = [...document.querySelectorAll('.cdk-overlay-pane,[role=dialog]')].filter(visible);
            return panes.reverse().find(pane => !pane.contains(box) && (inputFor(pane) ||
                pane.querySelector('.asset-item,flow-asset-picker,button.detail-add-to-prompt-btn') ||
                pane.querySelector('[data-asset-id],[data-media-id],[role=option] img,[role=gridcell] img') ||
                button(pane,/上传|上傳|upload/i)));
        };
        const session = state.pickerSession?.index === index ? state.pickerSession :
            (state.pickerSession = {index, opened:0, refreshed:false});
        const open = async () => {
            const add = trigger();
            if (!picker() && !attached() && add && !add.disabled && add.getAttribute('aria-expanded') !== 'true'
                && Date.now() - session.opened > 3000) {
                session.opened = Date.now();
                add.click();
            }
            return until(() => attached() || picker());
        };
        const key = fileKey(file.name);
        const uploadedTile = () => state.imageUploads.has(index) && unique(tiles().filter(tile => hasName(tile,key)));
        const matchingItem = () => {
            const pane = picker();
            if (!pane) return null;
            const items = [...pane.querySelectorAll(itemSelector)].filter(item => visible(item) &&
                !item.matches(':disabled,[aria-disabled=true]') && !item.parentElement?.closest(itemSelector));
            const tile = uploadedTile();
            const uploadedId = tile && mediaId(tile,tileMedia(tile));
            const byId = id => id && unique(items.filter(item => hasMediaId(item,id)));
            const byName = name => name && unique(items.filter(item => hasName(item,name) ||
                [...item.querySelectorAll('[title],[aria-label],[data-file-name]')].some(child => hasName(child,name))));
            return byId(savedMediaId) || byId(uploadedId) || byName(uniqueTitle) ||
                (state.imageUploads.has(index) && byName(key));
        };
        if (!state.imageUploads.has(index)) {
            if (savedMediaId || !inputFor(box)) await open();
            if (savedMediaId) await until(() => attached() || matchingItem());
            if (!attached() && !matchingItem()) {
                const input = await until(() => inputFor(picker()) || inputFor(box));
                if (attached()) return {ok:true};
                if (!matchingItem()) {
                    const transfer = new DataTransfer();
                    transfer.items.add(file);
                    if (input) {
                        input.files = transfer.files;
                        state.imageUploads.add(index);
                        input.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
                    } else {
                        if (picker()) {
                            document.querySelector('.cdk-overlay-backdrop')?.click();
                            if (!await until(() => !picker())) return {waiting:true,pending:'image-input'};
                        }
                        if (attached()) return {ok:true};
                        state.imageUploads.add(index);
                        for (const type of ['dragenter','dragover','drop'])
                            editor.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,composed:true,dataTransfer:transfer}));
                    }
                    session.sent = Date.now();
                    if (await until(attached)) return {ok:true};
                }
            }
        }
        if (attached()) return {ok:true};
        if (!picker()) await open();
        if (attached()) return {ok:true};
        const item = await until(matchingItem);
        if (!item) {
            if (attached()) return {ok:true};
            // A picker opened before upload may retain its original list.
            if (picker() && uploadedTile() && !session.refreshed && Date.now()-session.sent > 2500) {
                session.refreshed = true;
                document.querySelector('.cdk-overlay-backdrop')?.click();
                if (await until(() => !picker())) session.opened = 0;
            }
            return {waiting:true,pending:picker() ? 'image-picker' : 'image-open'};
        }
        if (attached()) return {ok:true};
        const selected = el => el?.matches('.asset-item-active,[aria-selected=true],[aria-pressed=true],[data-state=selected]');
        if (!selected(item) && !session.confirmed && session.clicked !== item) {
            session.clicked = item;
            item.click();
        }
        const add = await until(() => {
            if (attached()) return true;
            const pane = picker();
            const confirm = pane?.querySelector('button.detail-add-to-prompt-btn') ||
                button(pane,/添加到提示|加入提示|add to prompt/i);
            return selected(matchingItem()) && visible(confirm) && !confirm.matches(':disabled,[aria-disabled=true]') ? confirm : null;
        });
        if (add && add !== true && !attached() && !session.confirmed) {
            session.confirmed = true;
            add.click();
        }
        return await until(attached) ? {ok:true} : {waiting:true,pending:'image-confirm'};
    }
`);
  new Script(page.contents, {filename:'flow-page.js'});
  replace(flow, original, 'const W=' + JSON.stringify(page.contents));
  replace(flow, '(step==="image-confirm"?" 已加入提示框。":" 已出现在素材选择器中。")',
    '(step==="image-confirm"?" 已加入提示框。":step==="image-open"?" 的素材选择器已打开。":step==="image-input"?" 的上传控件可用。":" 已出现在素材选择器中。")');
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2.5 · 生成显示修复版', 'Atelier 1.2.6 · Flow 素材选择修复版');
  return [flow, studio];
}

function updateDesignAngles() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const native = assetRecord('MultiAngleController-BNKiNeUG.js');
  const camera = assetRecord('qwenMultiangleCamera-eygMUUIV.js');
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2.6 · Flow 素材选择修复版', 'Atelier 1.2.7');
  replace(overlay, '正面、右侧、背面、左侧', '正面 · 右侧 · 背面 · 左侧 ｜ 正交平视 0°');
  replace(overlay, 'const qe=me.type==="gen-image"?Gf(we.batchSize??we.batchCount):1,designPlacement=',
    'const qe=we.atelierDesign?.kind==="view"&&we.atelierDesign.viewMode==="series"?4:me.type==="gen-image"?Gf(we.batchSize??we.batchCount):1,designPlacement=');
  replace(overlay, 'const count = String(node.settings.batchCount || 1);',
    'const count = state.kind==="view"&&viewMode==="series"?"4":String(node.settings.batchCount || 1);');
  const start = overlay.contents.indexOf('    const angles = [[0, 0], [90, 0], [180, 0], [-90, 0]];');
  const end = overlay.contents.indexOf("\n  }\n  if (state.kind === 'variation'", start);
  if (start < 0 || end < 0) throw new Error('找不到四视图生成逻辑。');
  replace(overlay, overlay.contents.slice(start,end), `    const [face,yaw,profile]=[
      ['正面',0,'正对前面板，左右侧壁均不可见'],
      ['右侧',90,'从产品右侧向左看，产品前端朝画面左侧'],
      ['背面',180,'正对背板，左右侧壁均不可见'],
      ['左侧',-90,'从产品左侧向右看，产品前端朝画面右侧'],
    ][index%4];
    return prompt+'\\n只生成一张产品'+face+'正投影视图。以产品正面为 0°，方位角 '+yaw+'°，'+profile+
      '。使用工业制图正交平行投影，光轴与目标面垂直，穿过产品中心且平行地面，俯仰角 0°、横滚角 0°。'+
      '校正参考图的透视和俯仰，水平线保持水平，竖线保持垂直，平行边无透视收缩。不可俯拍、仰拍或露出水平顶面和底面。'+
      '保持同一产品的真实左右结构、统一比例、居中构图和完整轮廓，禁止镜像、拼图、文字和尺寸标注。';`);

  // Keep the canvas toolbar's original limits. Only the embedded design node uses full orbits.
  replace(overlay, 'if(state.nativeAngle)return atelierNormalizeNativeAngle(state.nativeAngle);',
    'if(state.nativeAngle)return atelierNormalizeNativeAngle({...state.nativeAngle,atelierOrbit:true});');
  replace(overlay, 'rotation:hasSavedAngles?atelierViewYaw(state.yaw||0):60,',
    'atelierOrbit:true,rotation:hasSavedAngles?atelierViewYaw(state.yaw||0):60,');
  replace(camera, 'rotation:Math.round(a(o,-90,90)),tilt:Math.round(a(Number.isFinite(t.tilt)?t.tilt:l.pitch,-30,60))',
    'rotation:Math.round(t.atelierOrbit?(t.rotation===-180?-180:o):a(o,-90,90)),tilt:Math.round(a(Number.isFinite(t.tilt)?t.tilt:l.pitch,t.atelierOrbit?-90:-30,t.atelierOrbit?90:60))');
  replace(camera, 'pitch:Math.round(a(e.vertical_angle,-30,60))', 'pitch:t.atelierOrbit?e.vertical_angle:Math.round(a(e.vertical_angle,-30,60))');
  replace(camera, 'function P(t){const e=M(t),n=c(t),', `function P(t){
    if(t.atelierOrbit){
      const {yaw,pitch}=M(t);
      const direction=pitch===90?"正上方垂直俯视":pitch===-90?"正下方垂直仰视":y(yaw);
      return "相机方位 "+yaw+"°（"+direction+"），以产品正面为 0°，右侧 90°，背面 180°，左侧 270°。俯仰角 "+
        pitch+"°（"+(pitch===0?"水平平视":pitch>0?"从上向下看":"从下向上看")+"），横滚角 0°。景别 "+
        T(t.scale)+"。只输出这一视角，保持产品几何结构、材质及光照一致。";
    }
    const e=M(t),n=c(t),`);

  replace(native, 'onAngleChange:o,onReset:f})', 'onAngleChange:o,onReset:f,inline=false})');
  replace(native, 'onAngleChange:a,onReset:c}', 'onAngleChange:a,onReset:c,inline:atelierInline}');
  replace(native, 'style:{perspective:`${h}px`},onKeyDown:g,',
    `style:{perspective:\`\${h}px\`},onKeyDown:g,
    onDoubleClick:inline?event=>{
      const face=document.elementFromPoint(event.clientX,event.clientY)?.closest("[data-orbit-face]");
      if(!face||!event.currentTarget.contains(face))return;
      event.preventDefault();
      event.stopPropagation();
      const [yaw,pitch]=face.dataset.orbitFace.split(",").map(Number);
      o(i==="camera"?yaw:-yaw,pitch);
    }:void 0,`);
  for (const [transform,yaw,pitch,name] of [
    ['Y(0deg)',0,0,'正面'],['Y(180deg)',180,0,'背面'],['Y(-90deg)',-90,0,'左侧'],
    ['Y(90deg)',90,0,'右侧'],['X(90deg)',0,90,'顶部'],['X(-90deg)',0,-90,'底部'],
  ]) {
    const style='style:{transform:"rotate'+transform+' translateZ(44px)"}';
    replace(native, style, '"data-orbit-face":inline?"'+yaw+','+pitch+'":void 0,title:inline?"双击转到'+name+'":void 0,'+style);
  }
  replace(native,'rotateY(${s}deg)','rotateY(${inline&&i==="camera"?-s:s}deg)');
  replace(native,'c.rotation+(a.clientX-c.x)*.5','c.rotation+(a.clientX-c.x)*(inline&&i==="camera"?-.5:.5)');
  for(const expr of ['s-c','s+c','c.rotation+(a.clientX-c.x)*(inline&&i==="camera"?-.5:.5)']){
    replace(native,'v('+expr+',-90,90)','v('+expr+',inline?-180:-90,inline?180:90)');
  }
  for(const expr of ['r-c','r+c','c.tilt+(a.clientY-c.y)*.45']){
    replace(native,'v('+expr+',-30,60)','v('+expr+',inline?-90:-30,inline?90:60)');
  }
  replace(native,'g({rotation:Math.round(V(t,-90,90)),tilt:Math.round(V(w,-30,60))})},[g])',
    'g({rotation:Math.round(V(t,atelierInline?-180:-90,atelierInline?180:90)),tilt:Math.round(V(w,atelierInline?-90:-30,atelierInline?90:60))})},[g,atelierInline])');
  replace(native,'const S=s=>Math.max',`function OrbitField({label,value,min,max,onChange,zoom}){
  const [draft,setDraft]=d.useState(null);
  const commit=()=>{
    const number=Number(draft);
    if(draft!==null&&draft.trim()&&Number.isFinite(number))onChange(Math.round(V(number,min,max)));
    setDraft(null);
  };
  return e.jsxs("div",{style:{display:"grid",gridTemplateColumns:"38px minmax(40px,1fr) 78px",alignItems:"center",gap:8,height:32,width:"100%"},
    children:[e.jsx("span",{children:label}),e.jsx("input",{type:"range",min,max,step:1,value,
      "aria-label":label+"滑块",style:{minWidth:0,width:"100%",accentColor:"var(--ad-accent)"},
      onChange:event=>onChange(Number(event.target.value))}),
    e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:3,background:"var(--ad-surface)",borderRadius:5,padding:"3px 5px"},
      children:[e.jsx("input",{type:"number",min,max,step:1,"aria-label":label+"数值",value:draft??value,
        style:{width:"100%",minWidth:0,color:"inherit",background:"transparent",textAlign:"right",fontVariantNumeric:"tabular-nums"},
        onChange:event=>setDraft(event.target.value),onBlur:commit,onKeyDown:event=>{
          event.stopPropagation();
          if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur()}
          if(event.key==="Escape"){event.preventDefault();setDraft(null)}
        }}),e.jsx("span",{style:{whiteSpace:"nowrap"},children:zoom?["特写","中等","广角"][value]:"°"})]})]});
}
const S=s=>Math.max`);
  replace(native,'className:"flex min-h-[240px] min-w-0 flex-1 flex-col"',
    'style:atelierInline?{width:"100%",alignSelf:"stretch"}:void 0,className:"flex min-h-[240px] min-w-0 flex-1 flex-col"');
  replace(native,'children:[e.jsx(L,{label:l("旋转")',`style:atelierInline?{width:"100%",gridTemplateColumns:"minmax(0,1fr)"}:void 0,
    children:atelierInline?[
      e.jsx(OrbitField,{label:l("旋转"),value:P,min:-180,max:180,onChange:t=>a(t,$)},"rotation"),
      e.jsx(OrbitField,{label:l("倾斜"),value:$,min:-90,max:90,onChange:t=>a(P,t)},"tilt"),
      e.jsx(OrbitField,{label:l("缩放"),value:z,min:0,max:2,zoom:true,onChange:t=>g({scale:t})},"scale")
    ]:[e.jsx(L,{label:l("旋转")`);
  return [overlay,native,camera,studio];
}

function useOrthographicView() {
  const overlay = assetRecord('useGenFullOverlayState-DqsfSLeL.js');
  const native = assetRecord('MultiAngleController-BNKiNeUG.js');
  const camera = assetRecord('qwenMultiangleCamera-eygMUUIV.js');
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2.7', 'Atelier 1.2.8');
  replace(native, 'style:{perspective:`${h}px`}', 'style:{perspective:inline?"none":`${h}px`}');
  replace(native, 'c=d.useCallback(()=>{g(Q)},[g])',
    'c=d.useCallback(()=>{g(atelierInline?{...Q,rotation:0,tilt:0,atelierOrbit:true}:Q)},[g,atelierInline])');
  replace(overlay, 'rotation:hasSavedAngles?atelierViewYaw(state.yaw||0):60,',
    'rotation:hasSavedAngles?atelierViewYaw(state.yaw||0):0,');
  replace(overlay, 'tilt:hasSavedAngles?(state.pitch||0):35,','tilt:state.pitch||0,');
  replace(overlay, "['native', '单视角']", "['native', '单视角 · 正交']");
  replace(overlay, "prompt = '围绕 @1 中的主体重新摆放相机并生成一张完整视图。",
    "prompt = '以 @1 的产品为依据，按指定方向绘制一张完整的工业设计正交投影图。校正参考照片原有的透视与拍摄角度。");
  const start = camera.contents.indexOf('    if(t.atelierOrbit){',camera.contents.indexOf('function P(t){'));
  const end = camera.contents.indexOf('    const e=M(t),n=c(t),',start);
  if(start<0||end<0)throw new Error('找不到单视角生成指令。');
  replace(camera,camera.contents.slice(start,end),`    if(t.atelierOrbit){
      const {yaw,pitch}=M(t);
      const face={0:"正面",90:"右侧",180:"背面",270:"左侧"}[yaw];
      let direction;
      if(Math.abs(pitch)===90){
        const top=pitch===90;
        direction=(top?"正俯视 TOP PLAN VIEW，从正上方垂直向下投影到水平面":"正仰视 BOTTOM PLAN VIEW，从正下方垂直向上投影到水平面")+
          "。视线严格平行产品竖轴，与目标面法线偏差 0°。所有竖直棱线投影为点，竖直前面板、背板和侧壁均无可见高度。"+
          "按实际遮挡关系显示"+(top?"顶面及伸出顶部轮廓的底座可见部分":"底面及未被底座遮挡的下表面")+
          "。禁止斜俯拍、斜仰拍和正面立体展示。画面内旋转 "+yaw+"°，零度时产品前方朝画面"+(top?"下":"上")+"。";
      }else if(pitch===0){
        direction="水平正交投影，俯仰角 0°，横滚角 0°，视线平行地面，水平顶面和底面投影为线。"+
          (face?"严格正对产品"+face+"，相邻垂直侧面不可见。":"仅绕产品竖轴旋转至指定方位。");
      }else{
        direction="按用户指定俯仰角 "+pitch+"° 正交投影，"+(pitch>0?"向下看":"向上看")+"，横滚角 0°。";
      }
      return "严格正交平行投影（orthographic projection），所有投射线平行，无消失点、无近大远小，平行边保持平行。"+
        direction+"相机方位 "+yaw+"°，以产品正面为 0°，右侧 90°，背面 180°，左侧 270°。俯仰角 "+pitch+
        "°，禁止额外倾斜。缩放仅改变画面占比（"+["特写","中等","广角构图，仍为正交投影"][t.scale]+
        "）。保持真实轮廓、分件、材质与配色，只输出指定单视图，无文字、无标注、无拼图。";
    }
`);
  return [overlay,native,camera,studio];
}

// --brand-icon <source.webp> <v1.2.8.exe> [output.exe] requires sharp.
async function applyAtelierIcon() {
  const sharp = createRequire(import.meta.url)('sharp');
  const sourceImage = sharp(readFileSync(iconSource));
  const iconAt = size => sourceImage.clone().resize(size, size, { fit: 'contain', background: '#00000000' }).ensureAlpha();
  const studio = assetRecord('StudioRoot-avsB3omU.js');
  replace(studio, 'Atelier 1.2.8', 'Atelier 1.2.9');
  replace(studio, 'title:"Qiaodoumayi Atelier",children:"Qiaodoumayi Atelier"', 'title:"Atelier",children:"Atelier"');
  const sidebar = assetRecord('window-icon-DMn6g5LD.png');
  sidebar.contents = await iconAt(128).png().toBuffer();

  // v1.2.8 has six RT_ICON entries and a separate raw RGBA window icon.
  const resources = sections.find(section => section.name === '.rsrc');
  const group = resources.offset + 141832;
  const directory = resources.offset + 400;
  if (exe.readUInt16LE(group + 4) !== 6) throw new Error('无法核对图标组。');
  for (let index = 0; index < 6; index++) {
    const entry = group + 6 + index * 14;
    const size = exe[entry] || 256;
    const record = directory + index * 16;
    const offset = resources.offset + exe.readUInt32LE(record) - resources.address;
    const capacity = exe.readUInt32LE(record + 4);
    if (exe.readUInt16LE(entry + 12) !== index + 1 || exe.readUInt32LE(entry + 8) !== capacity ||
        exe.readUInt32BE(offset + 16) !== size || offset + capacity > group) {
      throw new Error('图标资源布局不匹配。');
    }
    if (size === 32) {
      const oldPixels = await sharp(exe.subarray(offset, offset + capacity)).ensureAlpha().raw().toBuffer();
      const windowOffset = exe.indexOf(oldPixels);
      if (windowOffset < 0 || exe.indexOf(oldPixels, windowOffset + 1) >= 0) throw new Error('无法定位窗口图标。');
      const pixels = await iconAt(size).raw().toBuffer();
      pixels.copy(exe, windowOffset);
    }
    const png = await iconAt(size).png({ compressionLevel: 9 }).toBuffer();
    if (png.length > capacity) throw new Error('图标超出资源容量。');
    exe.fill(0, offset, offset + capacity);
    png.copy(exe, offset);
    exe.writeUInt32LE(png.length, record + 4);
    exe.writeUInt32LE(png.length, entry + 8);
  }
  return [studio, sidebar];
}

function collectCompactAssets(previousSections, additionalActiveAssets = []) {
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
    ...additionalActiveAssets,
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

const compact = brandIcon || orthographicView || designAngles || repairDesignDelivery || repairFlowPicker ? collectCompactAssets(['.adpack'], [
  ...(brandIcon || orthographicView ? ['qwenMultiangleCamera-eygMUUIV.js'] : []),
  'workspaceResourceSync-m8_Yu0LF.js', 'flowWebGeneration--Zwx2_ml.js', 'api.manager-BKKOAkTC.js',
  'openFromToolbar-wFCHaJWx.js', 'imageAnnotationSave-DZfv-YZx.js', 'agentAliyunOssMedia-CmkQKI_P.js',
])
  : repairFlowReferences || repairFlowNavigation || sketchFidelity || repairBrowserDisplay || repairOriginalOutputs || repairFlowUpload ? collectCompactAssets(['.adpack'], ['workspaceResourceSync-m8_Yu0LF.js', 'flowWebGeneration--Zwx2_ml.js'])
  : isolateFlowResults ? collectCompactAssets(['.adpack'], ['workspaceResourceSync-m8_Yu0LF.js'])
  : restoreDesignImageNodes || fitModifyPanel ? collectCompactAssets(['.adpack'])
  : compactBuild ? collectCompactAssets(['.adprev', '.adview', '.adguard']) : null;
const changedAssets = brandIcon ? await applyAtelierIcon()
  : orthographicView ? useOrthographicView()
  : designAngles ? updateDesignAngles()
  : repairFlowPicker ? repairFlowImagePicker()
  : repairDesignDelivery ? repairDesignOutputDelivery()
  : repairFlowUpload ? useFlowUploadControl()
  : repairOriginalOutputs ? restoreOriginalOutputDelivery()
  : repairBrowserDisplay ? recoverBrowserDisplayAndFlowTimeout()
  : sketchFidelity ? addSketchFidelityControls()
  : repairFlowNavigation ? waitForOriginalFlowProject()
  : repairFlowReferences ? fixFlowDesignReferences()
  : isolateFlowResults ? bindFlowResultsToTheirRuns()
  : fitModifyPanel ? fitModifyPanelToControls()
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
