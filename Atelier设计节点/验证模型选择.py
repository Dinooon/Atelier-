from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent
panel = (root / 'design-panel.js').read_text(encoding='utf-8')
style = (root / 'design-panel.css').read_text(encoding='utf-8')
build = (root / 'build.mjs').read_text(encoding='utf-8')

expected = {
    'shared_native_model_picker': 'function AtelierDesignPanel({ node, nodes, refs, thumbs, history, models = [], currentModel, currentModelConfig, activeDropdown, setActiveDropdown, selectedChannel, onSelectChannel, showHaiyiChannel, isModelHiddenInList, onSelectModel, isDark, updateNode, run, busy, error })' in panel
        and "children: h(AtelierGenModelPicker, {" in panel,
    'native_model_settings_and_memory': 'settings:AtelierModelSettings(e.type,js.current,model)' in build
        and 'AtelierRememberModel(e.type,model)' in build,
    'native_filtered_image_models': 'models:Lo,currentModel:C,currentModelConfig:Ks' in build,
    'native_channel_state': 'selectedChannel:$o,onSelectChannel:Bo,showHaiyiChannel:Vo' in build,
    'per_node_dropdown_state': "activeDropdown?.nodeId === node.id && activeDropdown?.type === 'model'" in panel,
    'native_selection_callback': "onSelect: (model) => { onSelectModel(model); setMessage(''); }" in panel,
    'all_three_design_nodes': all(f"type: 'atelier-design-{kind}'" in build for kind in ['variation', 'view', 'modify']),
    'single_panel_for_all_design_nodes': 'e.settings?.atelierDesign' in build and 'data-atelier-design-node' in panel,
    'free_view_has_model_selector': '...generationSettings' in panel,
    'legacy_configuration_support': "currentModel === 'nano-banana-hd' && id === 'nano-banana'" in panel,
    'model_picker_theme': '.ad-model-picker .node-dropdown-button' in style,
    'canvas_pointer_interaction': 'ad-model-field ad-interactive' in panel,
    'no_incorrect_models_api_configs_binding': "'Op=Zd(Ip);if(e.type==\"gen-image\"&&e.settings?.atelierDesign)return i.jsx(AtelierDesignPanel,{node:e,nodes:o,refs:qs,thumbs:Vr,history:lt,models:w.filter(model=>model.type===" not in build,
}
for name, passed in expected.items():
    print(f'{"PASS" if passed else "FAIL"} {name}')
if not all(expected.values()):
    sys.exit(1)
print(f'PASS {len(expected)} source contract checks')
