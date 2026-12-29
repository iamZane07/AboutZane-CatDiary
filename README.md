# 猫咪日记 · 手帐风个人网站（AboutZane × pink-aurora 集合优化版）

[中文](README.md) | [English](README.en.md)

本项目是作者此前两个开源个人网站项目的**合并与重构优化版**：

- 主页与交互基因来自 **[pink-aurora](https://github.com/iamZane07/pink-aurora)**
- 个人说明书与内容组件体系来自 **[AboutZane](https://github.com/iamZane07/AboutZane)**

我把这两个原本独立的站点合成了一个网站（个人主页 + 独立「个人说明书」页），统一了内容数据源，彻底重做了视觉主题，并针对两个旧版共同存在的 **SEO 抓不到正文、只能手改代码/Markdown、深色猫咪显示异常、跨平台构建与部署麻烦** 等问题做了系统性优化。

仓库里的页面文案全部是自然通顺的示例文字（保留了作者名 **小辰 / Zane**），个人域名、邮箱、赞赏码均已替换为占位示例，可放心 Fork 后直接改成自己的内容。

## 目录

- [两个原项目分别是什么](#两个原项目分别是什么)
- [这次合并到底做了什么（对比一览）](#这次合并到底做了什么对比一览)
- [重点优化详解](#重点优化详解)
- [效果预览](#效果预览)
- [目录结构](#目录结构)
- [快速开始](#快速开始)
- [如何修改内容](#如何修改内容)
- [构建与导出命令](#构建与导出命令)
- [部署上线](#部署上线)
- [常见问题](#常见问题)
- [作者与许可](#作者与许可)

---

## 两个原项目分别是什么

### 1. `pink-aurora` —— 粉色极光玻璃拟态个人主页

仓库：<https://github.com/iamZane07/pink-aurora>

一个粉蓝极光科技感的个人主页，2026 年 7 月发布，主要特点：

- 极光渐变背景 + 粒子动画、玻璃拟态（Glassmorphism）卡片、打字机签名效果、移动端触摸涟漪。
- 社交链接药丸按钮、**20 款手绘猫咪 SVG 导航卡片**、赞赏二维码弹窗。
- 支持中英双语切换、亮色/暗色主题切换。
- 所有文字集中在 `content.js`（一个 JS 常量对象 `CONTENT`）里维护；页面有 `index.html` 和 `about.html`。

### 2. `AboutZane` —— Markdown 驱动的个人说明书

仓库：<https://github.com/iamZane07/AboutZane>

一个参考 Apple 官网风格（纯白底、低饱和淡粉、大留白）的个人说明书（Personal Manual）单页模板，2026 年 10 月发布，主要特点：

- 所有内容写在 **`content.md`** 里，用 Markdown 语法加自定义组件（`kv` 键值表、`card` 卡片、`gallery` 相册、`quote` 引用、`sign` 签名等）组织。
- 自动解析标题生成**两级侧边目录**、章节锚点与滚动高亮；手机端收进折叠目录。
- 默认跟随系统的深浅色主题，手动切换后记忆偏好。

### 合并前的痛点

这两个站点各自好看，但放在一起用时会遇到几个绕不开的问题：

1. **两个内容源、两套维护方式**：主页改 `content.js`，说明书改 `content.md`，改一处信息要跑两个项目。
2. **正文完全依赖 JS 渲染（SEO 硬伤）**：`pink-aurora` 由 JS 读取 `content.js` 拼 DOM；`AboutZane` 必须在浏览器里 `fetch('content.md')` 再用 JS 解析 Markdown。搜索引擎爬虫若不执行 JS，抓到的正文几乎是空的；本地直接双击 `AboutZane/index.html` 还会被浏览器安全策略拦住 `fetch`。
3. **深色模式下的猫咪 SVG 问题**：原版猫咪 SVG 直接放深色底上，黑猫线条融底、部分猫脸填充异常，视觉很诡异。
4. **维护门槛高**：改组件或加链接要看 JS/Markdown 自定义语法，没有图形化编辑器；缺少 Windows 一键脚本和标准部署包导出。

---

## 这次合并到底做了什么（对比一览）

| 维度 | `pink-aurora`（主页） | `AboutZane`（说明书） | **猫咪日记（本项目）** |
| --- | --- | --- | --- |
| 站点结构 | 主页 + `about.html` | 单独一个说明书长页 | **主页 `index.html` + 独立说明书 `manual.html`**，左侧竖排标签一键互切，`about.html` 保留为免死链兼容跳转页 |
| 内容数据源 | `content.js`（JS 对象） | `content.md`（Markdown） | **统一为一份 `content.json`**，主页与说明书共用同一数据源与配置 |
| 正文渲染方式 | 浏览器执行 JS 后生成 DOM | 浏览器 `fetch` md 后 JS 解析生成 DOM | **Node 构建期静态预渲染成完整 HTML**，JS 只负责增强交互，关掉 JS 正文照样完整可读 |
| 视觉主题 | 粉蓝极光、玻璃拟态、粒子动画 | Apple 风纯白 + 淡粉极简 | **全新 B3 日系手帐风**：米色方格纸、奶白纸面、玫瑰粉点缀、拍立得拼贴、票根导航、左侧竖排标签（左上角为猫咪图标，无爱心） |
| 组件与章节 | 社交药丸、猫咪导航卡、打字机签名 | `kv/card/gallery/quote/sign` 自定义块 | 保留并打通说明书全部组件块（`p/h3/quote/kv/list/card/gallery/sign`），导航改为票根卡片，支持社交按钮与赞赏弹窗 |
| 猫咪素材 | 20 款猫咪 SVG，直接显示 | 无固定猫咪体系 | 继承 20 款 SVG，支持**后台可视挑选固定编号或默认随机**，深色自动加**奶白贴纸底托**防止黑猫融底 |
| 深浅色模式 | 手动切换为主 | 跟随系统 + 手动记忆 | **自动跟随系统 + 手动切换记忆 + 双击恢复跟随系统**，CSS 加载前内联脚本防闪色，深色专属配色与对比度精调 |
| 中英切换 | 支持 | 无 | 支持（基于 `site.en` 字段一键切换并记忆，按钮文案、社交标签等全部同步） |
| 目录与滚动 | 无 | 目录高亮 + 内部滚动 | **目录吸顶固定并智能跟随正文**（高亮章节始终可见、往回滚自动回位）+ 目录上滚轮不穿透正文 + 手动翻目录防抢操作 |
| 修改内容方式 | 手改 `content.js` | 手改 `content.md` 语法 | **自带可视化网页编辑器**（浏览器填表 + 实时预览 + 传图 + 选猫网格），也可以直接改 `content.json` |
| 跨平台与打包 | 纯静态文件直接上传 | 只有 macOS `.command` + `serve.mjs` | 根目录统一 `网站管理.command`（Mac）与 `网站管理.bat`（Windows），一键导出 zip / 上传目录，构建自动死链自检与备份回滚 |

---

## 重点优化详解

### 1. SEO 与首屏：从「JS 空壳」变成「完整静态页」

- 构建器 `tools/build-site.mjs` 直接读取 `content.json`，把首页和说明书的**全部正文、标题层级、目录、卡片、页脚**写进 `dist/index.html` 和 `dist/manual.html`。
- 完整生成 `<title>`、meta description、canonical、`theme-color`、Open Graph（标题、描述、分享图）与 Twitter Card 所需基础标签。
- 自动生成 JSON-LD 结构化数据（`Person` 和 `WebSite`），自动从社交列表提取 `sameAs` 与 `email`，自动同步 `alternateName`。
- 自动生成 `sitemap.xml`（只收录首页与说明书，不含跳转页 `about.html`）和 `robots.txt`。
- 字体请求加 `preconnect` 预热，主拍立得图加 `fetchpriority="high"`，其余图片开启异步解码 `decoding="async"` 和懒加载。

### 2. 视觉与猫咪 SVG 适配

- 推翻极光玻璃拟态，重做 **B3 手帐纸感主题**：米色方格纸背景、带细边框的奶白纸页、玫瑰粉票根与印章元素、拍立得胶带照片、手绘猫咪贴纸；支持左侧竖排切换标签，全屏下首页/说明书切换位置符合从左到右的视觉习惯。
- **深色猫咪贴纸方案**：不修改原 SVG 的颜色属性（避免填充后五官消失），而是在深色模式下给 `.cat-doodle` 加统一的奶白圆角贴纸底托和轻微阴影，白猫、橘猫、纯黑猫（5 号黑猫黄眼睛）在深底下全部清晰可爱。
- **随机猫只初始化一次**：默认 `doodleCat: "random"` 在页面加载时选定一只后固定，不会在切换主题或语言时反复跳变；在编辑器里可改成 1–20 任意固定编号。
- **加载减负**：正式页面不再内嵌 20 个隐藏 SVG `<img>` 预载池，实测每页猫咪 SVG 网络请求从 20+ 个降到仅可见的几个。

### 3. 说明书阅读体验

- **目录智能跟随与滚轮隔离兼顾**：阅读正文时侧边目录吸顶固定在屏幕上（修复了 `overflow-x: hidden` 破坏 sticky 导致目录框一起飞出屏幕的问题）；当前高亮章节快滑出舒适可视区时，目录自动平滑跟随，往回翻页也会自动滚回顶部。鼠标放在目录上滚动时只滚目录、不带动正文；手动翻目录后的约 1.6 秒内自动跟随短暂挂起，不抢你的操作。
- **平滑落点算法**：自研 `easeInOutCubic` 缓动动画（时长随距离自适应，上限约 620ms），滚轮/触摸/方向键可随时打断；卡片锚点直接挂在 `<article class="cat-card">` 上并预留 `scroll-margin-top`，落点完整露出卡片顶部粉色边条。
- **高亮防抖动**：平滑滚动途中用 `spyLock` 锁定目标高亮，不会一路闪中间章节。
- **移动端细节修复**：点击折叠目录里的链接先收起 `<details>` 面板、再测量目标位置，修掉了收起后页面高度塌陷导致落点偏下几百像素的问题。
- **历史记录与回顶部**：支持 `history.pushState` 和 `popstate`，浏览器前进/后退正常恢复；「回到顶部」平滑归 0 并清掉多余 `#hash`；页面加载/字体就绪后只对用户尚未手动滚动的锚点做一次免动画校正。

### 4. 可视化编辑器与数据安全

- **能改的全加上**：除了常规文案和图片，页脚 Copyright（支持 `{year}` 占位）、页脚小字、ICP 备案号与链接、页脚右侧链接（增删/上下移动）、赞赏弹窗标题与文案、界面小字（首页/说明书标签、跳转正文链接、目录标题、回顶部文案等）、英文版全部对应文案、SEO 标题/描述/关键词/默认分享图/`favicon`、拥有者姓名与 `alternateName`、浅深主题默认色、`defaultTheme`（`auto`/`light`/`dark`）、自定义 CSS（输出为独立 `dist/custom.css`）都能在表单里改。
- **自动联动**：自定义说明书的目录标题后，移动端折叠目录摘要文字会自动跟随；修改社交按钮英文标签不再覆盖自定义中文标签。
- **安全保存闭环**：保存前校验数据格式（坏 JSON 返回 400 提示且不破坏原文件）；保存前自动把旧版写进 `backups/` 带时间戳备份；写入采用临时文件原子替换；若构建抛错自动回滚，不污染 `dist/`。
- **构建后自检**：每次构建自动提取 HTML/CSS 里的本地资源引用，在产物中逐一核对是否存在死链，并在结果里报告 `missing`；自动清理 `dist/` 中本次未引用的残留文件与 `.DS_Store` 等系统垃圾。
- **防注入与路径安全**：HTML 文本统一转义，`href` 过滤 `javascript:`/`vbscript:` 等危险协议，本地静态服务限制目录穿越与隐藏文件访问。

### 5. 跨平台构建、打包与权限细节

- **入口合并为一个菜单**：Mac 用 `网站管理.command`，Windows 用 `网站管理.bat`（保持 GBK 编码、`chcp 936`、纯 CRLF 换行，杜绝中文乱码与 cmd 多行括号偏移报错），菜单只有 1–4 和退出选项，不再有一堆零散批处理。
- **零依赖 zip 打包**：`tools/zip-util.mjs` 用纯 Node 实现 zip 压缩与目录结构写入，不需要系统装 `zip` 或第三方 npm 包。
- **干净的产物权限**：构建结束统一把所有产物文件权限规范为 `0644`、目录 `0755`（在不支持 chmod 的 exFAT U 盘上自动跳过），避免部分静态服务器或 FTP 上传后出现 `403 Forbidden`；压缩包内的 Unix 权限位也同步为 `0644`。
- **路径兼容**：构建器和打包脚本对反斜杠路径、`./` 前缀做了归一化，含 `%` 等特殊字符的文件名在服务里也能安全处理。

---

## 效果预览

| 首页（浅色手帐风） | 个人说明书（独立两级目录） |
| --- | --- |
| ![首页预览](docs/screenshot-home.png) | ![说明书预览](docs/screenshot-manual.png) |

## 目录结构

```text
.
├── content.json              # 唯一数据源：全站文案、链接、组件、主题与 SEO 配置
├── 网站管理.command           # macOS 一键管理入口（双击运行）
├── 网站管理.bat               # Windows 一键管理入口（双击运行，GBK + CRLF）
├── static/                   # 前端源码（style.css、script.js、favicon、占位图）
├── cat/                      # 20 款原版猫咪涂鸦 SVG（cat/1.svg ~ cat/20.svg）
├── pic/                      # 相册/拼贴图片
├── uploads/                  # 编辑器里上传的图片存放目录
├── editor/                   # 可视化网页编辑器前端（index.html / editor.js / editor.css）
├── tools/
│   ├── build-site.mjs        # 静态构建器：content.json -> dist/，附带死链自检与权限规范化
│   ├── editor-server.mjs     # 本地编辑器服务（默认 http://127.0.0.1:4317）+ 保存/上传 API
│   ├── package.mjs           # 打包脚本：生成部署 zip 与上传目录
│   └── zip-util.mjs          # 零依赖纯 Node zip 写入器
├── dist/                     # 最终纯网站成品（33 个文件，上传网站只需传这里的全部内容）
├── backups/                  # 本地自动备份目录（已加入 .gitignore，不会提交到 GitHub）
├── docs/                     # README 展示截图
├── README.md                 # 中文说明文档
└── README.en.md              # 英文说明文档
```

## 快速开始

### 环境要求

- **Node.js 18 或更高版本**（推荐 LTS 20 / 22）：<https://nodejs.org/>
- **零第三方 npm 依赖**，不需要运行 `npm install`。

### 克隆仓库

```bash
git clone https://github.com/iamZane07/AboutZane-CatDiary.git
cd AboutZane-CatDiary
```

### 方式一：双击管理菜单（推荐新手）

- **macOS**：双击 `网站管理.command`（首次若被 Gatekeeper 提示，右键文件选「打开」即可；终端若提示权限可执行 `chmod +x 网站管理.command`）。
- **Windows**：双击 `网站管理.bat`。

菜单选项：

```text
1. 打开网页编辑器（改文字 / 传图，默认，直接按回车即可）
2. 只导出 zip 压缩包（上传平台直接传 zip）
3. 只导出上传文件夹（纯网页目录，直接传文件）
4. 两个都要（zip 压缩包 + 上传文件夹）
0. 退出
```

> 选项 2 / 3 / 4 会自动先刷新 `dist/`，再把 `AboutZane-CatDiary-Deploy.zip` 和 `AboutZane-CatDiary-Upload/` 导出到本项目的**上一级目录**。

### 方式二：命令行

```bash
node tools/editor-server.mjs            # 启动本地编辑器服务（默认 http://127.0.0.1:4317）
node tools/build-site.mjs               # 只根据 content.json 重建 dist/
node tools/package.mjs --mode both      # 同时导出 zip 与上传目录
node tools/package.mjs --mode zip       # 只导出 zip
node tools/package.mjs --mode dir       # 只导出上传目录
node tools/package.mjs --mode both --dest /path/to/output   # 指定导出目录
```

## 如何修改内容

### 1. 可视化编辑器（推荐）

运行菜单选项 `1` 或 `node tools/editor-server.mjs`，浏览器会自动打开（或手动访问 `http://127.0.0.1:4317/`）。左侧面板分栏清晰：

- **首页**：品牌名、顶部编号、主标题、简介、标签、主/副照片与图注、涂鸦猫（选随机或 1–20 号）、社交按钮与赞赏弹窗、票根导航卡片。
- **说明书**：页面标题/副标题/更新日期、8 个章节列表，每个章节里可增删/移动 `p`（段落）、`h3`（小标题）、`quote`（引用）、`kv`（键值表）、`list`（列表）、`card`（卡片，可带相册图注）、`sign`（签名）。
- **页脚、网站与 SEO**：版权文字（`{year}` 自动替换为当前年份）、备案、页脚链接、默认主题（跟随系统/浅色/深色）、域名、关键词、作者其他名字、自定义 CSS 等。

点击保存后自动写回 `content.json`、重建 `dist/`、生成备份。

### 2. 直接改 `content.json`

适合习惯用代码编辑器批量改文字的场景。一个简化的结构示例：

```json
{
  "site": {
    "brand": "小辰的猫咪日记",
    "defaultTheme": "auto",
    "hero": {
      "title": "把平凡的日子，\n过成喜欢的样子。",
      "bio": "这里写你的自我介绍……",
      "doodleCat": "random"
    },
    "ui": { "tabHome": "首页", "tabManual": "说明书" },
    "en": { "enabled": true, "navHome": "Home", "navManual": "Manual" }
  },
  "manual": {
    "title": "小辰的个人说明书",
    "tocTitle": "本页目录",
    "sections": [
      {
        "title": "前言",
        "blocks": [
          { "type": "quote", "text": "一句引言" },
          { "type": "p", "text": "普通段落文字……" }
        ]
      }
    ]
  }
}
```

改完后执行 `node tools/build-site.mjs` 重新生成 `dist/`。

## 部署上线

把 **`dist/` 里的全部文件**（或导出的 zip 解压后的内容）上传到任何静态空间即可——Nginx、Apache、宝塔面板、虚拟主机、阿里云 OSS / 腾讯云 COS 等，**不需要 Node 运行环境、不需要数据库**。

- **Cloudflare Pages / Vercel / Netlify**：导入仓库后，构建命令填 `node tools/build-site.mjs`，输出目录填 `dist`。
- **GitHub Pages**：Pages 默认只发布仓库根目录或 `docs/` 目录，推荐用 GitHub Actions 上传 `dist/` 作为 Pages artifact，或者把 `dist/` 里的内容推到专门的分支（如 `gh-pages`）根目录。
- **Nginx / Apache / 虚拟主机**：确保上传后的文件权限可读（本项目已自动设为 `0644`），直接访问首页即可。

## 常见问题

**Q1：双击本地 `dist/index.html` 能看吗？**
可以。因为所有正文、CSS 和 JS 都已经在 `dist/` 里，正文不依赖 `fetch` 加载数据文件；猫咪与照片也是相对路径 `<img>`，直接用浏览器打开就能看到完整页面（只有编辑器的图片上传 API 需要本地服务支持）。

**Q2：改了 `content.json` 为什么网页没变？**
网页源码不会自动监听文件变化，改完 `content.json` 后需要执行一次 `node tools/build-site.mjs`，或者用编辑器点「保存」（会自动触发构建）。

**Q3：Windows 上 `.bat` 打开中文乱码？**
本仓库的 `网站管理.bat` 已保存为 GBK 编码并带 `chcp 936`。请**不要**用某些默认 UTF-8 的编辑器另存覆盖它，否则在部分 Windows 命令提示符下会乱码。

**Q4：`backups/` 是什么，能删吗？**
是编辑器每次保存时自动留的历史版本备份（包括一份自动导出的 `manual.md`）。删除它不影响网站运行，下次保存会自动重建；它已被 `.gitignore` 忽略，不会进 Git 仓库或上传包。

## 更新记录

- **v2.0.2（2026-12-29）**：修复了一些BUG
- **v2.0.1（2026-12-27）**：修复 `body` 的 `overflow-x: hidden` 导致侧边目录 `position: sticky` 失效、长文阅读时目录飞出屏幕的问题；恢复并优化目录随正文智能平滑跟随（往下滚、往回滚均自动定位到舒适可视区，顶部默认高亮第一章），同时保留目录滚轮隔离与手动翻目录短暂挂起。
- **v2.0.0（2026-12-26）**：由 `AboutZane` 与 `pink-aurora` 合并为「猫咪日记」B3 手帐风模板，静态预渲染与可视化编辑器上线。

## 作者与许可

- 作者：**小辰（Zane）**
- 原项目：[AboutZane](https://github.com/iamZane07/AboutZane)（个人说明书）与 [pink-aurora](https://github.com/iamZane07/pink-aurora)（个人主页）
- 本项目代码基于 [MIT License](LICENSE) 开源。
