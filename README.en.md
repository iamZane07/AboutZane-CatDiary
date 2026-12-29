# Cat Diary · Journal-Style Personal Website (AboutZane × pink-aurora Merged & Optimized)

[中文](README.md) | [English](README.en.md)

This project is a **merger and ground-up optimization** of two of my earlier open-source personal website projects:

- Homepage DNA inherited from **[pink-aurora](https://github.com/iamZane07/pink-aurora)**
- Personal Manual structure & content blocks inherited from **[AboutZane](https://github.com/iamZane07/AboutZane)**

Both original sites have been combined into a single cohesive website (a homepage plus a standalone Personal Manual page), sharing one unified data source. The visual theme was rebuilt from scratch as a warm paper-journal aesthetic, and I systematically addressed the pain points both predecessors shared: **SEO crawlers seeing empty pages without JS, manual code/Markdown editing, broken cat SVGs in dark mode, and clunky cross-platform packaging.**

All copy in this repository is natural, ready-to-edit sample text (keeping the author's name **小辰 / Zane**). Domains, emails, and tip images are placeholders, so you can safely fork and personalize it.

## Table of Contents

- [The Two Original Projects](#the-two-original-projects)
- [What the Merger Did (Side-by-Side Comparison)](#what-the-merger-did-side-by-side-comparison)
- [Optimization Details](#optimization-details)
- [Screenshots](#screenshots)
- [Project Structure](#project-structure)
- [Quick Start](#quick-start)
- [Editing Content](#editing-content)
- [Build & Packaging Commands](#build--packaging-commands)
- [Deployment](#deployment)
- [FAQ](#faq)
- [Author & License](#author--license)

---

## The Two Original Projects

### 1. `pink-aurora` — Pink Aurora Glassmorphism Homepage

Repository: <https://github.com/iamZane07/pink-aurora>

Released in July 2026, a pink/blue aurora-tech personal homepage featuring:

- Aurora gradient backgrounds with particle animations, glassmorphism cards, a typewriter signature effect, and mobile touch ripples.
- Social link pill buttons, **20 hand-drawn cat SVG navigation cards**, and a tip QR-code modal.
- Chinese/English language toggle and light/dark theme toggle.
- Copy managed in `content.js` (a `CONTENT` JS object), with pages `index.html` and `about.html`.

### 2. `AboutZane` — Markdown-Driven Personal Manual

Repository: <https://github.com/iamZane07/AboutZane>

Released in October 2026, an Apple-inspired minimalist personal manual template (clean white canvas, soft desaturated pink, generous whitespace):

- Content written in **`content.md`** using Markdown plus custom components (`kv` key-value tables, `card`, `gallery`, `quote`, `sign`).
- Automatic **two-level sidebar table of contents**, anchor links, scroll-spy highlighting, and collapsible mobile navigation.
- System-aware light/dark theme with remembered manual override.

### Pain Points Before the Merger

1. **Two content sources, two workflows**: homepage edits in `content.js`, manual edits in `content.md`—updating a single detail meant maintaining two separate projects.
2. **Body text relied entirely on client-side JS (poor SEO)**: `pink-aurora` built DOM from `content.js` in the browser; `AboutZane` fetched `content.md` via `fetch()` and parsed Markdown in JS. Crawlers without JS saw almost no content, and opening `AboutZane/index.html` directly from disk was blocked by browser CORS restrictions.
3. **Broken cat SVGs in dark mode**: raw SVGs placed directly on dark backgrounds caused black cats to blend in and facial fills to disappear or look eerie.
4. **High maintenance friction**: adding links or components meant learning custom JS/Markdown schemas, with no GUI editor, no Windows launcher, and no one-click deployment archive.

---

## What the Merger Did (Side-by-Side Comparison)

| Dimension | `pink-aurora` (Homepage) | `AboutZane` (Manual) | **Cat Diary (This Project)** |
| --- | --- | --- | --- |
| Site structure | Homepage + `about.html` | Standalone long manual page | **Homepage `index.html` + Manual `manual.html`**, left vertical tabs to switch, `about.html` kept as a compatibility redirect (no dead links) |
| Content source | `content.js` (JS object) | `content.md` (Markdown) | **Unified single `content.json`** powering both pages and all settings |
| Rendering | Client-side DOM from JS | Browser `fetch` + JS Markdown parser | **Build-time static pre-rendering to full HTML**—JS only enhances interactivity; page reads completely with JS disabled |
| Visual theme | Pink-blue aurora, glassmorphism, particles | Apple-like white + soft pink minimalism | **Brand-new B3 paper-journal theme**: cream grid paper, warm white sheets, rose-pink accents, polaroid collages, ticket links, left tabs, cat icon (no heart) |
| Components | Social pills, cat nav cards, typewriter tag | `kv/card/gallery/quote/sign` blocks | Full manual block set (`p/h3/quote/kv/list/card/gallery/sign`), ticket-style link cards, social buttons & tip modal |
| Cat assets | 20 cat SVGs shown as-is | No built-in cat system | All 20 SVGs kept; **visual picker or default random mode**, automatic **cream sticker backing** on dark mode so black cats never vanish |
| Light / Dark | Primarily manual toggle | System + manual memory | **Auto-follow system + manual memory + double-click to reset to auto**, anti-flash inline head script, dark-tuned colors & contrast |
| Bilingual switch | Yes | No | Yes (`site.en` fields, persisted preference, UI labels & social labels synced) |
| TOC & scrolling | None | TOC highlight + inner scroll | **Sticky TOC with smart auto-follow** (active item always visible, scrolls back up too) + wheel isolation on TOC + manual-browsing hold |
| Editing workflow | Edit `content.js` by hand | Write `content.md` syntax | **Built-in visual web editor** (forms, live preview, image upload, cat grid), or edit `content.json` directly |
| Cross-platform & packaging | Upload static files manually | macOS `.command` + `serve.mjs` only | Unified `网站管理.command` (macOS) & `网站管理.bat` (Windows), one-click zip/folder export, link check, backups & rollback |

---

## Optimization Details

### 1. SEO & First Paint: From JS Shell to Full Static HTML

- `tools/build-site.mjs` renders **all text, headings, TOC, cards, and footers** into `dist/index.html` and `dist/manual.html` at build time.
- Full `<title>`, meta description, canonical URL, `theme-color`, Open Graph, and JSON-LD structured data (`Person` and `WebSite`) with `sameAs` and `email` extracted automatically from social links, plus `alternateName`.
- Automatic `sitemap.xml` (only homepage and manual; excludes `about.html`) and `robots.txt`.
- Performance touches: font host `preconnect`, hero polaroid `fetchpriority="high"`, async decoding on other images, and lazy loading.

### 2. Visual & Cat SVG Dark-Mode Adaptation

- Rebuilt the B3 scrapbook aesthetic instead of reusing glassmorphism: grid paper, soft borders, rose-pink ticket stubs, taped polaroids, left vertical tabs, and clean spacing on fullscreen layouts.
- **Sticker-backing solution**: instead of recoloring SVG fills (which erased cat faces), dark mode wraps `.cat-doodle` in a cream rounded sticker background with a soft shadow—white, tabby, and solid black cats stay crisp.
- **Random cat stability**: `doodleCat: "random"` picks once on load and stays fixed across theme/language toggles; pin any cat 1–20 in the editor.
- **Lean SVG requests**: removed the hidden 20-SVG preloader pool from production pages—visible SVG requests per page dropped from 20+ to just the few visible cats.

### 3. Manual Reading Experience

- **Smart auto-follow + wheel isolation**: while reading the article, the sidebar stays pinned (`position: sticky` fixed from a broken `overflow-x: hidden` on `body`), and glides smoothly so the active heading stays inside a comfortable visible zone—scrolling back up brings it back up too. When your cursor is over the TOC, wheel events scroll only the TOC, and auto-follow pauses for ~1.6s so manual browsing is never hijacked.
- **Smooth landing math**: custom `easeInOutCubic` rAF animation (duration scales with distance, capped at ~620ms), interruptible by wheel/touch/keys. Card anchors sit on `<article class="cat-card">` with `scroll-margin-top` so the pink top border is fully visible.
- **Scroll-spy lock**: `spyLock` prevents intermediate headings from flickering in the TOC while gliding.
- **Mobile fix**: tapping a mobile TOC link collapses the `<details>` drawer **before** measuring the target offset—eliminating the several-hundred-pixel landing shift caused by layout collapse.
- **History & back-to-top**: `history.pushState` + `popstate` restore views properly; "Back to top" eases to 0 and cleans the hash; font-load anchor correction runs only if the user hasn't scrolled manually.

### 4. Visual Editor & Data Safety

- **Everything editable**: copyright (with `{year}` placeholder), footer text, ICP text/link, sortable footer links, tip modal strings, UI micro-copy (tabs, skip link, TOC titles, back-to-top label), English translations, SEO title/description/keywords/OG image/favicon, `ownerName` & `alternateName`, light/dark theme colors, `defaultTheme` (`auto`/`light`/`dark`), and custom CSS (emitted as `dist/custom.css`).
- **Smart linkage**: mobile TOC summary follows custom TOC title; English social labels no longer overwrite custom Chinese labels.
- **Safe save pipeline**: validates JSON (returns HTTP 400 on malformed payloads without touching files), writes timestamped backups into `backups/` before saving, uses atomic temp-file writes, and rolls back if a build fails.
- **Post-build checks**: extracts all local asset references from generated HTML/CSS and verifies every one exists (`missing` report), then prunes stale or system-junk files (`.DS_Store`, etc.) from `dist/`.
- **Security basics**: HTML entity escaping, `javascript:`/`vbscript:` URL filtering, directory-traversal and dotfile protection in the local server.

### 5. Cross-Platform Packaging & Permissions

- **One launcher per OS**: `网站管理.command` (macOS) and `网站管理.bat` (Windows—GBK encoding, `chcp 936`, pure CRLF line endings to avoid garbled Chinese or `cmd` multi-line parenthesis offset bugs). Just 4 numbered actions plus exit.
- **Zero-dependency zip writer**: `tools/zip-util.mjs` writes zip archives in pure Node—no system `zip` binary or npm packages needed.
- **Normalized permissions**: builder sets all output files to `0644` and folders to `0755` (safely skipped on exFAT USB drives), and stores `0644` Unix modes inside the zip—preventing `403 Forbidden` on strict static hosts.

---

## Screenshots

| Homepage (Light Journal Theme) | Personal Manual (Two-Level TOC) |
| --- | --- |
| ![Homepage preview](docs/screenshot-home.png) | ![Manual preview](docs/screenshot-manual.png) |

## Project Structure

```text
.
├── content.json              # Single source of truth for all copy, links, blocks, theme & SEO
├── 网站管理.command           # macOS one-click launcher
├── 网站管理.bat               # Windows one-click launcher (GBK + CRLF)
├── static/                   # Source CSS, frontend JS, favicons, placeholder images
├── cat/                      # 20 original cat SVG doodles (cat/1.svg ~ cat/20.svg)
├── pic/                      # Collage / album images
├── uploads/                  # Images uploaded through the editor
├── editor/                   # Visual web editor (index.html / editor.js / editor.css)
├── tools/
│   ├── build-site.mjs        # Static builder: content.json -> dist/, link check & permissions
│   ├── editor-server.mjs     # Local editor server (default http://127.0.0.1:4317) + save/upload APIs
│   ├── package.mjs           # Deployment zip & upload-folder exporter
│   └── zip-util.mjs          # Pure Node zero-dependency zip writer
├── dist/                     # Final pure website (33 files—upload everything inside this folder)
├── backups/                  # Local automatic backups (gitignored, never committed)
├── docs/                     # README screenshots
├── README.md                 # Chinese documentation
└── README.en.md              # English documentation
```

## Quick Start

### Requirements

- **Node.js 18+** (LTS 20 / 22 recommended): <https://nodejs.org/>
- **Zero third-party npm dependencies**—no `npm install` needed.

### Clone

```bash
git clone https://github.com/iamZane07/AboutZane-CatDiary.git
cd AboutZane-CatDiary
```

### Option A: Double-click Menu Launcher (Recommended)

- **macOS**: Double-click `网站管理.command` (if Gatekeeper prompts on first run, right-click → Open; if permissions are needed, run `chmod +x 网站管理.command`).
- **Windows**: Double-click `网站管理.bat`.

Menu options:

```text
1. Open web editor (edit text / upload images — default, just press Enter)
2. Export deploy zip only
3. Export upload folder only (pure static files)
4. Export both (zip archive + upload folder)
0. Exit
```

> Options 2 / 3 / 4 refresh `dist/` first, then write `AboutZane-CatDiary-Deploy.zip` and `AboutZane-CatDiary-Upload/` into the **parent directory** of the project.

### Option B: Command Line

```bash
node tools/editor-server.mjs            # Local editor server (http://127.0.0.1:4317)
node tools/build-site.mjs               # Rebuild dist/ from content.json only
node tools/package.mjs --mode both      # Export both zip and upload folder
node tools/package.mjs --mode zip       # Zip only
node tools/package.mjs --mode dir       # Upload folder only
node tools/package.mjs --mode both --dest /path/to/output
```

## Editing Content

### 1. Visual Editor (Recommended)

Run menu option `1` or `node tools/editor-server.mjs` and open `http://127.0.0.1:4317/`. Panels are organized by area:

- **Homepage**: brand name, diary number, hero title & bio, tags, main/sub photos and captions, cat doodle (random or fixed 1–20), social buttons and tip modal, ticket link cards.
- **Manual**: page title/subtitle/date, chapters, and per-section add/remove/reorder of blocks (`p`, `h3`, `quote`, `kv`, `list`, `card` with photo captions, `sign`).
- **Footer, Site & SEO**: copyright (`{year}` auto-year), ICP info, footer links, default theme (`auto`/light/dark), domain, keywords, `alternateName`, custom CSS, and more.

Clicking Save writes `content.json`, rebuilds `dist/`, and creates a backup automatically.

### 2. Editing `content.json` Directly

Minimal example structure:

```json
{
  "site": {
    "brand": "小辰的猫咪日记",
    "defaultTheme": "auto",
    "hero": {
      "title": "把平凡的日子，\n过成喜欢的样子。",
      "bio": "Write your own bio here...",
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
          { "type": "quote", "text": "A short quote" },
          { "type": "p", "text": "A regular paragraph..." }
        ]
      }
    ]
  }
}
```

Then run `node tools/build-site.mjs` to regenerate `dist/`.

## Deployment

Upload **everything inside `dist/`** to any static host (Nginx, Apache, cPanel, object storage OSS/COS/S3). No database or Node runtime is needed on the server.

- **Cloudflare Pages / Vercel / Netlify**: build command `node tools/build-site.mjs`, output directory `dist`.
- **GitHub Pages**: use a GitHub Actions workflow to upload `dist/` as the Pages artifact, or push the contents of `dist/` to the root of a dedicated branch (like `gh-pages`).
- Update `site.url` in `content.json` to your production domain before going live so canonical URLs, Open Graph URLs, and `sitemap.xml` point to the right address.

## FAQ

**Q1: Can I open `dist/index.html` directly from my disk?**
Yes. Body content, CSS, and JS are already bundled as static files, and images use relative paths—no `fetch()` needed for content. Only the editor's live save/upload API requires running `editor-server.mjs`.

**Q2: I edited `content.json` but the page didn't change?**
The built site is plain static HTML and doesn't watch files. Run `node tools/build-site.mjs` after editing manually, or click Save inside the visual editor (which rebuilds automatically).

**Q3: Why is `网站管理.bat` showing garbled Chinese on Windows?**
It must stay saved as **GBK** with `chcp 936` and **CRLF** line endings. Avoid re-saving it as UTF-8 with editors that default to UTF-8.

**Q4: What is `backups/`? Can I delete it?**
It's timestamped snapshots created automatically by the editor on each save (plus an exported `manual.md`). Deleting it won't affect the site; it regenerates on the next save. It's gitignored and excluded from deploy packages.

## Changelog

- **v2.0.2 (2026-12-29)**: Fixed some bugs.
- **v2.0.1 (2026-12-27)**: Fixed sidebar `position: sticky` breaking due to `overflow-x: hidden` on `body` (the whole TOC flew off-screen on long pages); added smart smooth TOC auto-follow in both scroll directions, default top-section highlight, wheel isolation, and manual-browsing hold.
- **v2.0.0 (2026-12-26)**: Initial merged "Cat Diary" B3 journal theme combining `AboutZane` and `pink-aurora`, with static pre-rendering and the visual editor.

## Author & License

- Author: **小辰（Zane）**
- Source projects: [AboutZane](https://github.com/iamZane07/AboutZane) (personal manual) and [pink-aurora](https://github.com/iamZane07/pink-aurora) (homepage)
- Released under the [MIT License](LICENSE).
