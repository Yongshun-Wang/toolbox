# 微软 Edge 商店上架材料（sunshine起始页）

提交包：`toolbox-edge-store.zip`（由 `python3 store/build_store.py` 生成）
隐私政策 URL：https://yongshun-wang.github.io/toolbox/privacy.html
官网/支持 URL：https://github.com/Yongshun-Wang/toolbox

## 注册（你本人操作，一次性）
1. 打开 Partner Center：https://partner.microsoft.com/dashboard/microsoftedge
2. 用个人微软账号或 GitHub 账号登录，注册 Microsoft Edge 计划（免费）
3. 账户类型选「个人」，国家/地区选中国，发布者显示名称自定（注册后不可改）
4. 注册完成后：新建扩展 → 上传 toolbox-edge-store.zip → 按下表填写 → 提交认证

## 商店详情（Details 页）
- 类别：生产力（Productivity）
- 描述（250–10000字，粘贴下方全文）：

把新标签页变成你的个人工具箱。打开新标签页即进入聚焦模式：全屏背景、搜索框自动聚焦、置顶的常用网站以简化小条显示在搜索栏下方；鼠标右键即可平滑切换到工具界面，背景自动模糊，全部工具按分类整齐排列。

主要功能：
• 聚焦搜索：多引擎搜索（Google、Bing、DuckDuckGo、YouTube、GitHub、学术搜索），输入关键词即时筛选工具
• 置顶常用：把最常用的网站置顶，聚焦模式下搜索栏下方一键直达
• 自定义分类：自由新建、改名、删除分类，拖拽卡片即可换分类与排序
• 工具自由增删改：添加时输入网址，自动获取站点名称与图标，也可手动编辑
• 一键保存当前网页：左键点击扩展图标或网页右键，即可把当前网页保存到指定分类
• 自定义背景：导入本地图片、GIF 动图、视频，或使用在线图片链接为背景
• 深浅主题、时钟、背景预览、配置导出/导入备份、浏览器账户同步

隐私：工具、分类、置顶和主题支持浏览器账户同步，背景仅保存在本机。加载图标、在线背景及获取站点信息时会访问相关服务。无统计与广告。

默认内置 AI 对话、媒体娱乐、常用网站、Google 工具四类常用入口，安装后即可按自己的习惯增删调整。

- 搜索词（最多7个）：新标签页、工具箱、网址导航、聚焦搜索、常用网站、书签管理、起始页
- Logo：store/assets/logo-300.png
- 小宣传图：store/assets/promo-440x280.png
- 大宣传图：store/assets/promo-1400x560.png
- 截图：store/assets/screenshot-focus.png、screenshot-tools.png（1280×800）

## 隐私页（Privacy 页，照抄）
- 单一用途：把新标签页替换为个人工具导航页，聚合用户常用网站并提供聚焦搜索。
- 远程代码：否（所有代码都在包内）
- 数据收集：开发者不收集用户配置。浏览器同步及第三方资源请求见隐私政策。
- 权限理由：
  - storage/unlimitedStorage：本地存储背景和配置，使用浏览器同步存储保存工具、分类、置顶与主题。
  - contextMenus：扩展图标与网页右键菜单（关于/打开/保存到sunshine起始页）。
  - activeTab：用户点击图标保存当前网页时读取当前标签页标题与网址。
  - 可选主机权限：用户添加工具并点「自动获取」时，按需请求访问用户输入的网站以读取名称与图标，可拒绝。
- 隐私政策 URL：https://yongshun-wang.github.io/toolbox/privacy.html

## 可用性（Availability 页）
- 可见性：公开（Public），所有市场
- 定价：免费

## 认证备注（给审核员，可选填）
新标签页替换为工具导航；右键页面切换聚焦/工具模式；左键扩展图标保存当前网页。
无需注册额外账号，支持浏览器账户同步。默认链接均为公开常用网站。
