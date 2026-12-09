# Atelier

## 下载 Windows 版

**当前版本 `v1.2.4` · Flow 后台直出版**

[直接下载 Windows EXE（98.4 MB）](https://github.com/Dinooon/Atelier-/releases/download/v1.2.4/Atelier-v1.2.4-Windows.exe)
· [查看 GitHub 最新发布](https://github.com/Dinooon/Atelier-/releases/latest)
· [查看历史版本](https://github.com/Dinooon/Atelier-/releases)

更新时，先关闭正在运行的 Atelier，再打开下载的新版 EXE。可以保留旧版 EXE，方便切回。

## 更新记录

### [v1.2.4 · Flow 后台直出版](https://github.com/Dinooon/Atelier-/releases/tag/v1.2.4)

2026 年 12 月 9 日

- Flow 渠道新增 Nano Banana 3。先在 Atelier 内置浏览器登录 Flow 并打开目标项目，再回到画布选择该模型。
- 点击「修改」节点的「生成」后，Atelier 在后台上传参考图、提交提示词，并将匹配到的成品回填到画布的结果节点。生成期间无需切换页面或手动确认。
- 大参考图会按内置浏览器的单次传输上限分段传送。提交未确认时会显示具体阶段，后台只触发一次生成操作。
- 已用本地 Chromium 验证单次触发和结果轮询入口。真实 Flow 账号的出图与回填尚未联测。

### [v1.2.3 · 智能改图原图版](https://github.com/Dinooon/Atelier-/releases/tag/v1.2.3)

2026 年 12 月 6 日

- 智能改图读取原图，按原图尺寸合成并保存标注。原图不可读时，在打开编辑器前提示。
- 「修改」「新视图」「产品变体」支持拖动参考图排序。缩略图跟随指针，其他图片滑动让位，落位框显示新的引用编号。排序随节点保存，生成时按该顺序发送参考图。
- 适配 Flow 的图片比例下拉菜单，切换比例后读取页面设置确认结果。

### [v1.2.2 · Flow 上传修复版](https://github.com/Dinooon/Atelier-/releases/tag/v1.2.2)

2026 年 12 月 3 日

- Flow 图片参考优先通过网页文件选择控件上传，并按 `@1`、`@2` 的顺序确认素材已加入提示框后才提交。
- 参考图添加超时时，提示会指出卡在哪张图，以及素材是否已出现在选择器中。

### [v1.2.1 · 原图回传修复版](https://github.com/Dinooon/Atelier-/releases/tag/v1.2.1)

2026 年 12 月 2 日

- 恢复历史中已完成但未显示到画布的 Flow 成品。新输出只接收本次任务的图片，生成动画不再显示上一轮成品。
- 发送到 Eagle、对话、画布、素材库或 Photoshop 时读取原图。生成占位框按所选比例创建。
- 改善内置浏览器切回时的网页显示，并区分 Flow 项目加载、连接中断和操作超时。对同一 Flow 项目中的已知成品优先复用素材 ID。
- 草图渲染新增「严格保形」和「轻微润饰」，并移除「草图上色」。

### [v1.2.0 · 修改节点布局修复版](https://github.com/Dinooon/Atelier-/releases/tag/v1.2.0)

2026 年 12 月 1 日

- 「修改」节点外框随表单内容调整，修复节点底部出现大块空白的问题。
- 三个设计节点生成的图片使用画布默认图片工具栏，已保存的设计成品可自动转为可编辑原图。
- 保留 Flow 生图渠道入口、原生角度面板和上游文本联动。
