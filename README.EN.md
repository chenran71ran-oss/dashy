<div align="center">

<img src="public/mech/blue.png" alt="Home Lab pixel mecha mark" width="96">

# Home Lab

**One place for the websites, self-hosted services and information you use every day.**

A Chinese-first start page built on [Dashy](https://github.com/Lissy93/dashy) 4.10 · No server needed: it runs on Cloudflare Workers · Your desktop and phone share one configuration

[![MIT License](https://img.shields.io/badge/License-MIT-2563eb?style=flat-square)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Deploy-Cloudflare_Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)](docs/home-lab/deployment.md)
[![Vue 3](https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vuedotjs&logoColor=white)](docs/home-lab/architecture.md)
[![Themes](https://img.shields.io/badge/Built--in_themes-62-8b5cf6?style=flat-square)](docs/home-lab/theme-readability.md)
[![Based on Dashy 4.10](https://img.shields.io/badge/Based_on-Dashy_4.10-0ea5e9?style=flat-square)](https://github.com/Lissy93/dashy)

[How it differs](#-how-it-differs-from-upstream-dashy) · [What we added](#-what-we-optimised-and-added) · [Quick start](#-quick-start) · [Usage](docs/home-lab/usage.md) · [Changelog](CHANGELOG.md) · [中文](README.md)

<img src="docs/assets/home-lab/overview.webp" alt="Home Lab overview: website cards with English descriptions grouped by category, Liquid Glass theme" width="900">

</div>

> [!NOTE]
> The interface and the linked guides are written in Chinese. This page summarizes them in English.

## 🔀 How it differs from upstream Dashy

Dashy is an excellent self-hosted start page. Home Lab keeps its three views, widgets and configuration format, moves it onto Cloudflare, and reworks speed, icons, themes and editing around one goal: a page Chinese-speaking users open every day.

| | Upstream Dashy | Home Lab |
| --- | --- | --- |
| **Where it runs** | Your own server or Docker; a Node service reads and writes `conf.yml` on disk | Cloudflare Workers + KV. **No server needed**; the free tier is usually enough for personal use |
| **Theme and favourites** | The chosen theme is stored in each browser | Theme, colours and favourites live in KV, so every device looks the same |
| **Sign-in** | Built-in username and password (optional server-side Basic Auth), or Keycloak / OIDC | Password checked in the Worker, signed HttpOnly session cookie; secrets kept in Worker Secrets |
| **Language** | English first, with community translations | Chinese first: interface, theme names, widget guidance and docs |
| **Start-up** | — | Start-up JavaScript 1541 KB → 685 KB; start-up requests 3 → 1 |
| **Website icons** | Remote favicons or third-party icon services | Worker proxy with KV cache, official vector marks for brands, white backgrounds removed, a four-step fallback so no card is blank |
| **Themes** | The upstream set | 62 themes, each contrast-audited; new Liquid Glass theme; the login page follows the theme |
| **Editing** | In-page editor that writes back to the server's file | Fill in missing icons and descriptions in one pass; every save is backed up and restorable for 30 days |
| **After a deployment** | — | Open tabs refresh to the new version by themselves; if you are editing, you are asked to save first |

> "—" means upstream has no equivalent handling or there is no comparable number. Figures compare this fork before and after its own optimisations; details are in the sections below.

## 🛠 What we optimised and added

### ⚡ Faster start-up, and no stuck pages after a deployment

| Item | Before | Now |
| --- | --- | --- |
| Start-up JavaScript | 1541 KB | 685 KB, and the editor has since been removed from start-up |
| Requests at start-up (session check + configuration) | 3 | 1 |
| Pixel mecha logo | 739 KB | 54 KB |
| Default theme's Latin fonts | 577 KB (TTF) | 237 KB (WOFF2) |

- The icon catalogue, emoji table, configuration dialog (with YAML and schema validation) and the editor load only when needed; returning visitors download the app code in parallel.
- Categories you have visited stay mounted, so switching back is instant; while the browser is idle, icons of other categories are processed ahead of time.
- The 30-second configuration poll no longer re-renders the page when nothing changed.
- Static assets are cached long-term by content hash, so a second visit downloads almost nothing.
- Tabs left open across a deployment no longer end up with buttons that do nothing: missing old files return 404 and the page refreshes to the new version.
- The build checks for circular imports between code chunks and fails if it finds one, so a blank page cannot be deployed.

Measurement conditions and numbers: [start-up performance](docs/home-lab/startup-performance.md) (Chinese).

### 🖼️ Icons: transparent, sharp, and never left blank

- **Official vector marks for brands**: nearly 50 brands, including GitHub, Telegram, TikTok, ChatGPT, Claude, DeepSeek, Apple Music and Alibaba Cloud. Transparent, sharp at any size. Saved copies of a brand's favicon are shown as the vector mark with no configuration change.
- **Single-colour marks follow the theme**: black-and-white logos such as GitHub, X, OpenAI and Manus turn light on dark themes and dark on light themes.
- **White backgrounds removed automatically** in a background thread (Web Worker). Photos and avatars are left alone.
- **A four-step fallback**: the saved image through the Worker proxy → the site's root favicon → a bundled brand icon or an anonymous direct load → a theme-coloured glyph for the kind of site (monitoring, speed test, server, shop, academic…). Previously the last step was an initial or nothing.
- **No more sign-in pop-ups from other sites**: cross-origin icons load anonymously, so a protected favicon cannot trigger the browser's HTTP authentication prompt.
- **Fast reads**: the Worker merges concurrent requests for the same icon and caches results in KV for 3 days and in the browser for 1 day; failures and reads slower than 1 second are written to the Worker logs.
- **Built-in icon library**: more than 2,200 icons (387 in colour), searchable by category and by Chinese or English keyword.

See [icon transparency and sharpness](docs/home-lab/icon-transparency.md) · [icon loading and authentication](docs/home-lab/icon-auth.md) (Chinese).

### 🎨 62 themes, each checked for readability

- **New Liquid Glass theme**: colour glows over a dark base, with frosted panels, cards and buttons that have lit edges. Four sliders set the glow, panel, card and button transparency; when the system asks for reduced transparency, solid surfaces are used instead.
- **Every theme contrast-audited**: site names, descriptions, category tabs, the search box and the workspace sidebar reach at least 4.5:1 in all themes, with a regression script. After upstream 4.10 rebuilt the workspace sidebar, 8 themes were recalibrated.
- All upstream themes are included, each with a Chinese name; starred themes sync across devices.
- The login page, theme menu, context menu and pixel mecha mark follow the current theme's colours.

See the [theme readability audit](docs/home-lab/theme-readability.md) (Chinese).

### ✍️ Manage everything without writing YAML

- Add, edit and drag to reorder websites and categories on the page, and preview before saving.
- **Fill in icons and descriptions**: find websites missing an icon or a description, read each site's own icon and English description, then review and apply.
- Every cloud save backs up the previous version, restorable from the configuration history for 30 days.

### ☁️ Cloud and security

- The admin password is checked in the Worker; the session cookie is signed, HttpOnly and SameSite, and lasts 30 days, renewed (at most once a day) whenever the page is opened, so a browser used within 30 days stays signed in. Changing the password ends old sessions at once.
- The admin password and widget API keys are kept in Worker Secrets, never in frontend code.
- Before sign-in only the theme colours are public; bookmarks and pages require signing in.
- The icon proxy checks targets and redirects, never forwards your cookies, and cannot reach private networks.

### 🧩 Interface details

- Phone layouts reworked in all three views: title, search and settings proportions, 44 px touch targets.
- Context menus use one shared overlay, so the system menu no longer covers them and they no longer collapse into a thin strip in the focus view.
- Widgets have Chinese guidance and data source hints; the clock and weather widgets were redesigned, and weather uses OpenWeather with one decimal place.

### 🧪 Engineering quality

- ESLint problems cleared from 679 to 0.
- Automated checks cover frontend components, Worker APIs, theme contrast and chunk cycles in the build.
- Each change is made on its own branch, and the changelog follows the real commits, so everything can be traced and rolled back.

Full record: [changelog](CHANGELOG.md) (Chinese).

## 🧭 What is kept from upstream

| Overview `/home` | Focus `/minimal` | Workspace `/workspace` |
| --- | --- | --- |
| Every category, website and widget on one page | Switch categories with tabs and see only that one | Navigation on the left, the website or widget opens on the right |

<p align="center">
  <img src="docs/assets/home-lab/focus.png" alt="Focus view with category tabs, Nord Frost theme" width="560">
  &nbsp;
  <img src="docs/assets/home-lab/mobile.webp" alt="Focus view on a phone, Catppuccin theme" width="180">
</p>
<p align="center">
  <img src="docs/assets/home-lab/workspace.png" alt="Workspace with the expanded sidebar listing websites by category, Tokyo Night theme" width="560">
</p>

- The three views, and the new workspace sidebar from upstream 4.10 (collapse it to an icon rail, or expand it to search).
- All 94 upstream widgets (weather, calendar, RSS, custom API and more) and the configuration format.
- Service status: HTTP checks now run in the Worker; ICMP ping and system information can use your own host backend.

> [!NOTE]
> Some features need more than the Worker: ICMP ping and host information require an optional backend; whether the workspace can embed a website depends on that site allowing iframes; widgets need their own services and credentials. Upstream server-side options such as Docker and SSO are not available automatically. See [feature boundaries](docs/home-lab/features.md) (Chinese).

## 🚀 Quick start

All you need is a Cloudflare account. No server of your own is required.

1. **Fork** this repository, then create a Workers project in Cloudflare and connect it to the repository.
2. **Create a KV namespace** and put its ID in the build variable `HOME_KV_NAMESPACE_ID`.
3. **Set the admin password** by adding the runtime Secret `ADMIN_TOKEN`.
4. **Deploy**, and optionally bind a custom domain.
5. **Sign in**, add categories and websites, click "保存到云端" (Save to cloud), then refresh on another device to see them.

Full steps, build commands and variables are in the [deployment guide](docs/home-lab/deployment.md) (Chinese).

> [!TIP]
> Do not commit your personal website list, cookies or API keys to a public repository. They belong in your own KV and Worker Secrets.

<details>
<summary><b>Local development</b></summary>

```bash
npm ci
npm run dev      # Vite dev server (frontend only), http://localhost:8080
npm run build    # Production build into dist/, with the chunk cycle check
npx eslint .     # Lint
npx vitest run && node --test tests/*.test.mjs   # Frontend and Worker tests
node scripts/theme-audit/audit.mjs --fixed       # Contrast audit for all 62 themes
```

The full save and sign-in flow needs the Worker API; see the [maintenance guide](docs/home-lab/maintenance.md) (Chinese).

</details>

## 📚 Documentation

The guides below are in Chinese.

| I want to… | Read |
| --- | --- |
| Deploy, set up KV and a custom domain | [Deployment guide](docs/home-lab/deployment.md) |
| Add websites, change icons, use widgets | [Usage guide](docs/home-lab/usage.md) |
| Know whether a feature needs an API or backend | [Feature boundaries](docs/home-lab/features.md) |
| Troubleshoot saving, icons, weather or embedding | [FAQ](docs/home-lab/faq.md) |
| Understand icon transparency, loading order and fallbacks | [Icon transparency and sharpness](docs/home-lab/icon-transparency.md) · [Icon loading and authentication](docs/home-lab/icon-auth.md) |
| See the theme contrast audit | [Theme readability audit](docs/home-lab/theme-readability.md) |
| See how start-up speed was measured | [Start-up performance](docs/home-lab/startup-performance.md) |
| Understand the code layout | [Architecture and file map](docs/home-lab/architecture.md) |
| Branch, verify, release and roll back | [Maintenance guide](docs/home-lab/maintenance.md) |
| Look up every change | [Changelog](CHANGELOG.md) · [Commit index](docs/home-lab/history.md) |
| Look up Dashy's original configuration fields | [Upstream docs index](docs/readme.md) (English) |

## 🧱 Tech stack and layout

**Vue 3 + Vite (rolldown)** frontend · **Cloudflare Workers + KV** backend and storage · **Vitest + node:test** tests

| Path | Contents |
| --- | --- |
| `src/` | Frontend: three views, themes, widgets, editor, icon processing |
| `cloud/` | Worker: sign-in, KV configuration and history, icon discovery and proxy, site descriptions, weather, probes |
| `public/portal-icons/` | Bundled brand icons and icon packs (sources in [SOURCES.md](public/portal-icons/SOURCES.md)) |
| `scripts/` | Brand icon generation, icon pack sync, theme audit, build checks |
| `tests/` | Frontend component, Worker API and utility tests |
| `docs/home-lab/` | User and maintenance guides for this project |

## 🤝 Contributing

Issues and pull requests are welcome. Work on a separate branch and run the checks and tests above before submitting; the pull request template lists what to describe about your verification. See the [contributing guide](CONTRIBUTING.md).

## 🙏 Acknowledgements

- [Dashy](https://github.com/Lissy93/dashy) is the foundation of this project. Navigation, themes, widgets and the configuration system come from Alicia Sykes and the upstream contributors; the original introduction is kept in [README_UPSTREAM.md](README_UPSTREAM.md).
- Icon sources: [Simple Icons](https://simpleicons.org/), [Lobe Icons](https://github.com/lobehub/lobe-icons), [OpenMoji](https://openmoji.org/) (CC BY-SA 4.0), [Lucide](https://lucide.dev/) (load-failure stand-ins only) and [QX-icons](https://github.com/chenran71ran-oss/QX-icons).

## 📄 License

[MIT](LICENSE), with the upstream copyright notice retained. Third-party icons, fonts and trademarks remain under their own licences and ownership. This is an independent fork of Dashy maintained by Kenneth ([@chenran71ran-oss](https://github.com/chenran71ran-oss)) and is not an official Dashy release.
