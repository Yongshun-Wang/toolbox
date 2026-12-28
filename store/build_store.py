#!/usr/bin/env python3
"""从 extension/ 生成微软 Edge 商店上架版（store/dist + toolbox-edge-store.zip）。

商店版与 GitHub 版的差异：
- 通用默认工具集（无个人书签、无版权/代理类链接）
- 无版权默认背景（程序生成的渐变图）
- 权限收窄：activeTab 代替 tabs，站点访问改为按需申请（optional_host_permissions）
- 去掉自带更新检查（商店版走商店自动更新）
- 新标签页、弹窗、设置、存储、同步等功能使用同一套源码，不做正则替换
"""
import base64, io, json, re, shutil, zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC, DIST = ROOT / "extension", ROOT / "store" / "dist"

GENERIC_SEED = [
    ("🤖 AI 对话", [
        ("ChatGPT", "OpenAI 对话助手", "https://chatgpt.com/"),
        ("Claude", "Anthropic 对话助手", "https://claude.ai/"),
        ("Gemini", "Google 对话助手", "https://gemini.google.com/"),
        ("DeepSeek", "深度求索对话助手", "https://chat.deepseek.com/"),
        ("豆包", "字节跳动 AI 助手", "https://www.doubao.com/chat/"),
        ("Perplexity", "AI 搜索问答", "https://www.perplexity.ai/"),
    ]),
    ("🎬 媒体与娱乐", [
        ("YouTube", "视频平台", "https://www.youtube.com/"),
        ("哔哩哔哩", "弹幕视频网站", "https://www.bilibili.com/"),
        ("X", "社交媒体", "https://x.com/"),
        ("Reddit", "社区论坛", "https://www.reddit.com/"),
        ("Spotify", "音乐流媒体", "https://open.spotify.com/"),
        ("Netflix", "影视流媒体", "https://www.netflix.com/"),
    ]),
    ("🌐 常用网站", [
        ("GitHub", "代码托管与协作", "https://github.com/"),
        ("知乎", "问答社区", "https://www.zhihu.com/"),
        ("微博", "社交媒体", "https://weibo.com/"),
        ("维基百科", "自由的百科全书", "https://zh.wikipedia.org/"),
        ("百度", "中文搜索引擎", "https://www.baidu.com/"),
        ("Bing", "微软搜索引擎", "https://www.bing.com/"),
    ]),
    ("☁️ Google 工具", [
        ("Gmail", "电子邮件", "https://mail.google.com/"),
        ("Google Drive", "云端硬盘", "https://drive.google.com/"),
        ("Google Docs", "在线文档", "https://docs.google.com/"),
        ("Google Sheets", "在线表格", "https://sheets.google.com/"),
        ("Google Calendar", "日历", "https://calendar.google.com/"),
        ("Google Translate", "翻译", "https://translate.google.com/"),
        ("Google Maps", "地图", "https://maps.google.com/"),
        ("Google Scholar", "学术搜索", "https://scholar.google.com/"),
    ]),
]

def host(url):
    return re.sub(r"^https?://", "", url).split("/")[0]

def gradient_bg(w=1920, h=1080):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    top, mid, bot = (24, 38, 92), (64, 70, 160), (150, 90, 170)
    for y in range(h):
        t = y / h
        c = tuple(int((top[i] if t < .5 else mid[i]) +
                      ((mid[i] if t < .5 else bot[i]) -
                       (top[i] if t < .5 else mid[i])) * (t * 2 % 1))
                  for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    glow = Image.new("RGB", (w, h), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for cx, cy, r, col in [(420, 240, 380, (70, 110, 220)),
                           (1560, 820, 460, (190, 110, 200)),
                           (1500, 180, 260, (90, 190, 220))]:
        gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    glow = glow.filter(ImageFilter.GaussianBlur(180))
    img = Image.blend(img, Image.blend(img, glow, .55), .8)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=88)
    return buf.getvalue()

def main():
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(SRC, DIST)
    (DIST / "README.md").unlink(missing_ok=True)

    # 通用 seed，复用已有图标
    seed_src = (SRC / "seed.js").read_text(encoding="utf-8")
    icons = json.loads(re.search(r"const SEED_ICONS = (\{.*\});", seed_src, re.S).group(1))
    keep = {host(u) for _, items in GENERIC_SEED for _, _, u in items}
    icons = {h: v for h, v in icons.items() if h in keep}
    seed = [{"cat": c, "items": [list(i) for i in items]} for c, items in GENERIC_SEED]
    (DIST / "seed.js").write_text(
        '"use strict";\n/* 商店版通用默认工具集 */\nconst SEED_DATA = ' +
        json.dumps(seed, ensure_ascii=False) +
        ";\nconst SEED_ICONS = " + json.dumps(icons) + ";\n", encoding="utf-8")

    # 无版权默认背景
    bg = base64.b64encode(gradient_bg()).decode()
    (DIST / "bg.js").write_text(
        '"use strict";\n/* 商店版默认背景：程序生成的渐变图 */\n'
        f'const DEFAULT_BG = "data:image/jpeg;base64,{bg}";\n', encoding="utf-8")

    # manifest：名称、版本、权限收窄
    m = json.loads((DIST / "manifest.json").read_text(encoding="utf-8"))
    # 版本号直接继承 extension/manifest.json，避免本地版和商店版版本漂移。
    m.update(name="sunshine起始页",
             description="聚焦搜索、工具分类与置顶、自定义图片/GIF/视频背景、一键保存网页，支持浏览器账户同步与配置导入导出。")
    m["permissions"] = ["storage", "unlimitedStorage", "contextMenus", "activeTab"]
    m.pop("host_permissions", None)
    m["optional_host_permissions"] = ["<all_urls>"]
    m["default_locale"] = "zh_CN"
    loc = DIST / "_locales" / "zh_CN"; loc.mkdir(parents=True, exist_ok=True)
    (loc / "messages.json").write_text(json.dumps({
        "appName": {"message": "sunshine起始页"},
        "appDesc": {"message": m["description"]}}, ensure_ascii=False, indent=2), encoding="utf-8")
    (DIST / "manifest.json").write_text(
        json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 更新实现是唯一按渠道替换的脚本。所有页面、后台逻辑与共享状态代码原样复制。
    # 商店自动更新，因此不得请求 GitHub 更新或显示本地一键更新入口。
    (DIST / "updater.js").write_text(
        '"use strict";\n/* Microsoft Edge 商店版：由商店自动更新。 */\n',
        encoding="utf-8")

    # 打包 zip（manifest 在根目录）
    zpath = ROOT / "store" / "toolbox-edge-store.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(DIST.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(DIST))
    print(f"dist files: {sum(1 for f in DIST.rglob('*') if f.is_file())}, "
          f"zip: {zpath.stat().st_size/1024:.0f} KB, seed tools: "
          f"{sum(len(i) for _, i in GENERIC_SEED)}, icons kept: {len(icons)}")

if __name__ == "__main__":
    main()
