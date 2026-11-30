<div align="center">

<img src="public/mech/blue.png" alt="Home Lab 像素机甲标识" width="96">

# Home Lab

**一个入口，放下你的常用网站、自建服务和每天要看的信息。**

基于 [Dashy](https://github.com/Lissy93/dashy) 4.10 深度改造的中文导航主页 · 不需要服务器，跑在 Cloudflare Workers 上 · 电脑和手机共用同一份配置

[![MIT License](https://img.shields.io/badge/License-MIT-2563eb?style=flat-square)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Deploy-Cloudflare_Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)](docs/home-lab/deployment.md)
[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vuedotjs&logoColor=white)](docs/home-lab/architecture.md)
[![Themes](https://img.shields.io/badge/内置主题-62-8b5cf6?style=flat-square)](docs/home-lab/theme-readability.md)
[![Based on Dashy 4.10](https://img.shields.io/badge/Based_on-Dashy_4.10-0ea5e9?style=flat-square)](https://github.com/Lissy93/dashy)

[和上游有什么不同](#-和上游-dashy-有什么不同) · [优化与更新](#-主要优化与更新) · [快速开始](#-快速开始) · [使用指南](docs/home-lab/usage.md) · [变更日志](CHANGELOG.md) · [English](README.EN.md)

<img src="docs/assets/home-lab/overview.webp" alt="Home Lab 总站视图：按分类排列的网站卡片和英文说明，液态玻璃主题" width="900">

</div>

## 🔀 和上游 Dashy 有什么不同

Dashy 是一个优秀的自托管导航页。Home Lab 保留了它的三种视图、小组件和配置体系，在此基础上把运行方式搬到 Cloudflare，并围绕「中文用户每天打开」这件事重做了速度、图标、主题和编辑体验。

| | 上游 Dashy | Home Lab |
| --- | --- | --- |
| **运行在哪** | 自己的服务器或 Docker，Node 服务读写磁盘上的 `conf.yml` | Cloudflare Workers + KV，**不需要服务器**，个人使用免费额度通常够用 |
| **主题与收藏** | 主题选择存在各自的浏览器里 | 主题、配色和收藏存在 KV，换一台设备也一样 |
| **登录** | 内置账号密码（可选服务端 Basic Auth），或接 Keycloak / OIDC | 密码在 Worker 端校验，签名的 HttpOnly 会话 Cookie；密钥放 Worker Secret |
| **界面语言** | 英文为主，可切换社区翻译 | 中文优先：界面、主题名、小组件说明和文档都是中文 |
| **启动速度** | — | 首屏脚本 1541 KB → 685 KB，启动请求 3 次 → 1 次 |
| **网站图标** | 远程 favicon 或第三方图标服务 | Worker 代理 + KV 缓存，品牌用官方矢量图，白底自动去除，四级兜底不留空 |
| **主题** | 上游主题集 | 62 个主题逐个做对比度审查，新增液态玻璃，登录页跟随主题 |
| **编辑** | 页面内编辑器，保存写回服务器文件 | 一键补齐缺失的图标与说明；每次保存自动备份，30 天内可恢复 |
| **部署之后** | — | 旧页面发现新版本会自动刷新；编辑中先提示保存，不丢修改 |

> 「—」表示上游没有对应的处理，或这里没有可比的数字。表中数字是本 fork 优化前后的对比，细节见下方各节。

## 🛠 主要优化与更新

### ⚡ 启动更快，部署后不会卡住

| 项目 | 优化前 | 现在 |
| --- | --- | --- |
| 首屏 JavaScript | 1541 KB | 685 KB，之后又去掉启动时的编辑器 |
| 启动时的请求（会话检查 + 配置） | 3 次 | 1 次 |
| 像素机甲标识 | 739 KB | 54 KB |
| 默认主题的拉丁字体 | 577 KB（TTF） | 237 KB（WOFF2） |

- 图标目录、表情表、配置对话框（含 YAML 和 schema 校验）、编辑器都改为按需加载；登录过的浏览器并行下载应用代码。
- 访问过的分类保持挂载，切回来直接显示；浏览器空闲时提前处理其他分类的图标。
- 30 秒配置轮询在内容没变时不再重新渲染整页。
- 静态资源按内容哈希长期缓存，第二次打开几乎不用重新下载。
- 部署新版本后，还开着的旧页面不会再出现「点按钮没反应」：缺失的旧文件返回 404，页面自动刷新到新版本。
- 构建时检查代码分块之间的循环导入，有循环就构建失败，不会部署出空白页。

测量条件和数字见 [启动性能](docs/home-lab/startup-performance.md)。

### 🖼️ 图标：透明、清晰，读不到也不留空

- **品牌用官方矢量图**：GitHub、Telegram、抖音、ChatGPT、Claude、DeepSeek、Apple Music、阿里云等近 50 个品牌，背景透明，任何尺寸都清晰。已保存的官网 favicon 会自动换成矢量图，配置不用改。
- **单色标志跟随主题**：GitHub、X、OpenAI、Manus 这类黑白标志，深色主题下变浅，浅色主题下变深。
- **自动去白底**：白底 favicon 在后台线程（Web Worker）里去掉背景，照片和头像不处理。
- **四级兜底**：经 Worker 代理读取保存的图片 → 读网站根目录的 favicon → 内置品牌图标或匿名直连 → 按网站类型显示主题色图标（监控、测速、服务器、商店、学术……）。原来最后只剩首字母或空白。
- **不再弹出分站登录框**：跨源图标用匿名方式加载，受保护的 favicon 不会触发浏览器的 HTTP 认证弹窗。
- **读得快**：Worker 合并同一图标的并发请求，结果在 KV 缓存 3 天、浏览器缓存 1 天；读取失败或超过 1 秒会写进 Worker 日志，方便排查。
- **自选图库**：2200 多个内置图标（含 387 个彩色图标），按分类和中英文关键词搜索。

详见 [图标透明化与清晰度](docs/home-lab/icon-transparency.md) · [图标加载与身份验证](docs/home-lab/icon-auth.md)。

### 🎨 62 个主题，每个都校准过可读性

- **新增液态玻璃**：深色底上的彩色光晕，面板、卡片、按钮都是带高光边缘的毛玻璃。四个滑块分别调光晕、面板、卡片和按钮的透明度；系统开启「减少透明度」时自动改用实心背景。
- **逐个审查对比度**：网站名、说明、分类标签、搜索框、工作台侧栏在所有主题下都不低于 4.5:1，有脚本回归检查。上游 4.10 重做工作台侧栏后，8 个主题重新校准。
- 包含上游的全部主题，均有中文名称；可收藏常用主题，收藏跨设备同步。
- 登录页、主题菜单、右键菜单和像素机甲标识的配色跟随当前主题。

详见 [主题可读性审查](docs/home-lab/theme-readability.md)。

### ✍️ 不写 YAML 也能管理

- 页面内添加、编辑、拖拽排序网站和分类，保存前可预览。
- **补齐图标与说明**：一键找出缺图标、缺说明的网站，读取网站自己的图标和英文描述，预览确认后再应用。
- 每次保存到云端都会自动备份上一版，可在配置历史中恢复（保留 30 天）。

### ☁️ 云端与安全

- 管理员密码在 Worker 端校验，会话 Cookie 签名并设为 HttpOnly、SameSite，有效期 12 小时；改密码后旧会话立即失效。
- 管理员密码和小组件的 API 密钥放在 Worker Secret 中，不进前端代码。
- 登录前只公开主题颜色，书签和页面信息必须登录后才能读取。
- 图标代理会检查目标地址和跳转，不转发你的 Cookie，也不能用来访问私有网络。

### 🧩 界面细节

- 三种视图的手机布局重新调整：标题、搜索和配置入口的比例，44px 触控尺寸。
- 右键菜单改为统一的浮层，不再被系统菜单盖住，也不会在专注视图里变成细长竖条。
- 小组件补充中文说明和数据源提示；时钟和天气组件重新排版，天气接入 OpenWeather，温度保留一位小数。

### 🧪 工程质量

- ESLint 从 679 个问题清到 0。
- 前端组件、Worker 接口、主题对比度、构建分块循环都有自动检查。
- 每次改动在独立分支完成，变更日志按真实提交记录，可追溯、可回滚。

完整记录见 [变更日志](CHANGELOG.md)。

## 🧭 保留的上游能力

| 总站 `/home` | 专注 `/minimal` | 工作台 `/workspace` |
| --- | --- | --- |
| 所有分类、网站和小组件一次铺开 | 按分类标签切换，只看当前这一类 | 左侧导航，右侧直接打开网页或小组件 |

<p align="center">
  <img src="docs/assets/home-lab/focus.png" alt="专注视图：按分类标签切换，北境霜蓝主题" width="560">
  &nbsp;
  <img src="docs/assets/home-lab/mobile.webp" alt="手机上的专注视图，奶油猫主题" width="180">
</p>
<p align="center">
  <img src="docs/assets/home-lab/workspace.png" alt="工作台：展开的侧栏按分类列出网站，东京之夜主题" width="560">
</p>

- 三种视图，以及上游 4.10 的新工作台侧栏（可收起成图标栏，也可展开搜索）。
- 上游的 94 种小组件（天气、日历、RSS、自定义 API 等）和配置格式。
- 服务状态检测：HTTP 检测改由 Worker 执行；ICMP Ping 和系统信息可接入自己的主机后端。

> [!NOTE]
> 有些能力需要额外条件：ICMP Ping 和主机信息需要可选后端；工作台能否嵌入网页取决于目标网站是否允许 iframe；小组件需要对应服务和授权。上游的 Docker、SSO 等服务端选项不会自动可用。详见 [功能边界](docs/home-lab/features.md)。

## 🚀 快速开始

只需要一个 Cloudflare 账号，不需要自己的服务器。

1. **Fork** 本仓库，在 Cloudflare 中创建 Workers 项目并连接仓库。
2. **创建 KV 命名空间**，把它的 ID 填进构建变量 `HOME_KV_NAMESPACE_ID`。
3. **设置管理员密码**：添加运行时 Secret `ADMIN_TOKEN`。
4. **部署**并绑定自定义域名（可选）。
5. **登录**后添加分类和网站，点击「保存到云端」，在另一台设备上刷新即可看到。

完整步骤、构建命令和变量说明见 [部署指南](docs/home-lab/deployment.md)。

> [!TIP]
> 个人网站列表、Cookie 和 API 密钥不要提交到公开仓库。它们都保存在你自己的 KV 和 Worker Secret 中。

<details>
<summary><b>本地开发</b></summary>

```bash
npm ci
npm run dev      # Vite 开发服务器（仅前端），http://localhost:8080
npm run build    # 生产构建，输出到 dist/，并检查分块循环
npx eslint .     # 代码检查
npx vitest run && node --test tests/*.test.mjs   # 前端与 Worker 测试
node scripts/theme-audit/audit.mjs --fixed       # 62 个主题的对比度审查
```

完整的保存、登录流程需要 Worker API，见 [维护指南](docs/home-lab/maintenance.md)。

</details>

## 📚 文档

| 我想… | 看这里 |
| --- | --- |
| 部署、配置 KV 和自定义域名 | [部署指南](docs/home-lab/deployment.md) |
| 添加网站、换图标、用小组件 | [使用指南](docs/home-lab/usage.md) |
| 知道某个功能要不要 API 或后端 | [功能边界](docs/home-lab/features.md) |
| 排查保存、图标、天气、嵌入问题 | [常见问题](docs/home-lab/faq.md) |
| 了解图标透明化、读取顺序和兜底 | [图标透明化与清晰度](docs/home-lab/icon-transparency.md) · [图标加载与身份验证](docs/home-lab/icon-auth.md) |
| 查看主题对比度审查结果 | [主题可读性审查](docs/home-lab/theme-readability.md) |
| 了解启动速度的测量方法 | [启动性能](docs/home-lab/startup-performance.md) |
| 理解代码结构 | [架构与文件导航](docs/home-lab/architecture.md) |
| 分支协作、验证、上线和回滚 | [维护指南](docs/home-lab/maintenance.md) |
| 查阅每次改动 | [变更日志](CHANGELOG.md) · [提交历史索引](docs/home-lab/history.md) |
| 查 Dashy 原版配置字段 | [上游文档索引](docs/readme.md) |

## 🧱 技术栈与结构

**Vue 3 + Vite（rolldown）** 前端 · **Cloudflare Workers + KV** 后端与存储 · **Vitest + node:test** 测试

| 路径 | 内容 |
| --- | --- |
| `src/` | 前端：三种视图、主题、小组件、编辑器、图标处理 |
| `cloud/` | Worker：登录、KV 配置与历史、图标读取与代理、网站描述、天气、探针 |
| `public/portal-icons/` | 内置品牌图标与图标包（来源见 [SOURCES.md](public/portal-icons/SOURCES.md)） |
| `scripts/` | 品牌图标生成、图标包同步、主题审查、构建检查脚本 |
| `tests/` | 前端组件、Worker 接口与工具函数测试 |
| `docs/home-lab/` | 本项目的用户与维护文档 |

## 🤝 参与贡献

欢迎提 Issue 和 PR。改动请在独立分支进行，提交前运行上面的检查和测试命令；PR 模板会提示需要说明的验证范围。详见 [贡献指南](CONTRIBUTING.md)。

## 🙏 致谢

- [Dashy](https://github.com/Lissy93/dashy)：本项目的基础。导航、主题、小组件和配置体系均来自 Alicia Sykes 与上游贡献者，原版介绍保留在 [README_UPSTREAM.md](README_UPSTREAM.md)。
- 图标资源：[Simple Icons](https://simpleicons.org/)、[Lobe Icons](https://github.com/lobehub/lobe-icons)、[Lucide](https://lucide.dev/)、[Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji)、[Icons8 Flat Color](https://github.com/icons8/flat-color-icons)、[QX-icons](https://github.com/chenran71ran-oss/QX-icons)。

## 📄 许可证

[MIT](LICENSE)，保留上游版权声明。第三方图标、字体和商标遵循各自的许可与权利归属。本项目是 Dashy 的独立 fork，由 Kenneth（[@chenran71ran-oss](https://github.com/chenran71ran-oss)）维护，不代表 Dashy 官方发布。
