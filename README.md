# 🧰 我的工具箱 · My Toolbox

个人聚合工具导航站：AI、科研工具、气候数据、云平台、媒体与 Google 全家桶，一站直达。
共 74 个入口，含浏览器书签导入并重新分类的网址。

**在线访问：** https://yongshun-wang.github.io/toolbox/

**浏览器扩展版：** 在 [Releases](../../releases) 下载 `toolbox-extension.zip`，
解压后以「加载已解压的扩展程序」装入 Chrome / Edge，新标签页即是工具箱。
扩展版额外支持：自定义背景（本地/在线图片、GIF 动图、视频）、自定义分类、
拖拽卡片换分类与排序、工具自由增删改、按链接自动获取名称与图标。
安装与功能说明见 [`extension/README.md`](extension/README.md)。

## 功能

- 聚焦模式：打开页面默认聚焦搜索框，背景图全屏显示、不显示快捷链接；
  鼠标右键（或双击）切换到工具界面，背景图模糊；再右键或按 Esc 返回
- 分类卡片导航（AI 对话 / AI 平台与社区 / 科研工具 / 气候与海洋数据 / 云平台与算力 /
  在线小工具 / 媒体与娱乐 / Google 全家桶）
- 多引擎搜索（Google / Bing / DuckDuckGo / YouTube / GitHub / Scholar），输入关键词实时筛选卡片
- 卡片置顶收藏、自定义添加网址（保存在浏览器本地）
- 每个站点显示其真实 favicon 图标（构建时抓取并内嵌为 base64，不依赖外部图标服务）
- 深色 / 浅色主题切换，时钟显示
- 按 `/` 快速聚焦搜索框
- 纯静态单文件，零依赖，GitHub Pages 直接托管

## 自定义

编辑 `index.html` 中的 `DATA` 数组即可增删分类与网址；也可以在页面上点「＋ 添加网址」，
自定义网址会保存在浏览器 `localStorage` 中。

## 设计借鉴

参考了 GitHub 上的高星个人导航 / 仪表盘项目：

- [glance](https://github.com/glanceapp/glance)（★38.8k）— 信息聚合仪表盘
- [homepage](https://github.com/gethomepage/homepage)（★34.3k）— 可定制起始页
- [Dashy](https://github.com/lissy93/dashy)（★27.3k）— 个人仪表盘与小组件
- [Homer](https://github.com/homer-dashboard/homer)（★11.8k）— 极简静态主页
- [Flame](https://github.com/pawelmalak/flame)（★6.7k）— 应用与书签起始页

本站借鉴其分类卡片、搜索筛选与配置驱动的思路，以单文件静态页实现，便于 GitHub Pages 托管。
