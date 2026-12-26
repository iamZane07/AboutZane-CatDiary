#!/usr/bin/env node
/**
 * 从 content.json 预渲染整个网站（纯 Node，无第三方依赖）：
 *   - index.html     首页（完整静态 HTML）
 *   - manual.html    个人说明书（完整正文 + 目录 + 锚点）
 *   - about.html     旧链接兼容跳转页
 *   - robots.txt / sitemap.xml
 *   - manual.md      自动导出的纯文本阅读备份（内容以 content.json 和可视化编辑器为准）
 *
 * 运行：node tools/build-site.mjs
 */
import { readFile, writeFile, cp, mkdir, rm, readdir, rename, stat, chmod } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve, relative, sep, posix } from 'node:path';
import { isJunkName } from './zip-util.mjs';

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const BLOCK_TYPES = ['p', 'quote', 'h3', 'list', 'kv', 'card', 'gallery', 'sign'];

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 本地路径统一成正斜杠，兼容用户在编辑器里输入 ./ 或 Windows 反斜杠 */
function cleanSrc(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (/^(https?:|data:|blob:|\/\/)/i.test(s)) return s;
  return s.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

async function writeAtomic(filePath, content) {
  await mkdir(dirname(filePath), { recursive: true });
  const tmp = filePath + '.' + process.pid + '.tmp';
  await writeFile(tmp, content, 'utf8');
  await chmod(tmp, 0o644);
  try {
    await rename(tmp, filePath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EEXIST')) {
      await writeFile(filePath, content, 'utf8');
      await rm(tmp, { force: true });
    } else throw err;
  }
}

function safeHref(raw) {
  const url = String(raw == null ? '' : raw).trim();
  if (!url) return '';
  if (/^(javascript|vbscript|data):/i.test(url)) return '';
  return url;
}

function fmtInline(text) {
  const escaped = esc(text);
  return escaped
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const clean = safeHref(url.replace(/&amp;/g, '&'));
      if (!clean) return label;
      const isExt = /^https?:\/\//i.test(clean);
      const hrefAttr = esc(clean);
      return isExt
        ? `<a href="${hrefAttr}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : `<a href="${hrefAttr}">${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>');
}

function renderParagraphs(text) {
  const groups = String(text || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  if (!groups.length) return '';
  return groups.map(g => `<p>${g.split(/\n/).map(line => fmtInline(line)).join('<br>')}</p>`).join('\n');
}

function escLines(text) {
  return esc(text).replace(/\n/g, '<br>');
}

function pad2(n) { return String(n).padStart(2, '0'); }
function shortTitle(title) { return String(title || '').split(/[｜|]/)[0].trim(); }
function subTitle(title) { const parts = String(title || '').split(/[｜|]/); return parts.length > 1 ? parts.slice(1).join('｜').trim() : ''; }

function resolveCatSvg(choice, fallback) {
  const raw = String(choice || 'random');
  if (raw === 'random') {
    const n = Math.floor(Math.random() * 20) + 1;
    return { src: `cat/${n}.svg`, random: true };
  }
  if (/^cat\/\d+\.svg$/.test(raw)) return { src: raw, random: false };
  return { src: fallback || 'cat/1.svg', random: false };
}

function externalAttrs(href) {
  return /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
}

function photoHtml(photo) {
  return `<figure class="cat-photo"><div class="cat-photo-frame"><span class="cat-tape"></span><img src="${esc(cleanSrc(photo.src))}" alt="${esc(photo.title || '照片')}" loading="lazy" decoding="async"></div><figcaption><strong>${fmtInline(photo.title || '')}</strong>${photo.desc ? `<span>${fmtInline(photo.desc)}</span>` : ''}</figcaption></figure>`;
}

function renderBlock(block, id) {
  switch (block.type) {
    case 'p':
      return renderParagraphs(block.text);
    case 'quote':
      return `<blockquote class="cat-quote">${renderParagraphs(block.text) || `<p>${fmtInline(block.text || '')}</p>`}</blockquote>`;
    case 'h3':
      return `<h3 class="cat-h3"${id ? ` id="${id}"` : ''}>${fmtInline(block.text || '')}</h3>`;
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = Array.isArray(block.items) ? block.items : [];
      if (!items.length) return '';
      return `<${tag}>${items.map(i => `<li>${fmtInline(i)}</li>`).join('')}</${tag}>`;
    }
    case 'kv': {
      const items = Array.isArray(block.items) ? block.items : [];
      if (!items.length) return '';
      return `<dl class="cat-kv">${items.map(pair => `<div><dt>${fmtInline(Array.isArray(pair) ? pair[0] : '')}</dt><dd>${fmtInline(Array.isArray(pair) ? pair[1] : '')}</dd></div>`).join('')}</dl>`;
    }
    case 'card': {
      const photos = Array.isArray(block.photos) ? block.photos.filter(p => p && p.src) : [];
      const emoji = block.emoji ? `<span class="card-emoji">${esc(block.emoji)}</span>` : '';
      return `<article class="cat-card"${id ? ` id="${id}"` : ''}><h3>${emoji}${fmtInline(block.title || '')}</h3>${renderParagraphs(block.text)}${photos.length ? `<div class="cat-gallery">${photos.map(photoHtml).join('')}</div>` : ''}</article>`;
    }
    case 'gallery': {
      const photos = Array.isArray(block.photos) ? block.photos.filter(p => p && p.src) : [];
      return photos.length ? `<div class="cat-gallery">${photos.map(photoHtml).join('')}</div>` : '';
    }
    case 'sign':
      return `<p class="cat-sign">${fmtInline(block.text || '')}</p>`;
    default:
      return '';
  }
}

function buildManualModel(manual) {
  const sections = (manual.sections || []).map((sec, sIdx) => {
    const id = `s-${pad2(sIdx)}`;
    const tocItems = [];
    const blocksHtml = (sec.blocks || []).map((b, bIdx) => {
      let blockId = '';
      if ((b.type === 'h3' || b.type === 'card') && (b.text || b.title)) {
        blockId = `${id}-b${bIdx + 1}`;
        tocItems.push({ id: blockId, label: b.type === 'card' ? b.title : b.text });
      }
      return renderBlock(b, blockId);
    }).join('\n');
    return { id, no: pad2(sIdx), title: sec.title || '未命名章节', short: shortTitle(sec.title), sub: subTitle(sec.title), tocItems, blocksHtml };
  });
  return sections;
}

function renderTocLinks(sections, mobile) {
  return sections.map(s => {
    const subs = s.tocItems.length
      ? `<div class="toc-subs">${s.tocItems.map(t => `<a href="#${t.id}" data-toc-link>${esc(t.label)}</a>`).join('')}</div>`
      : '';
    const label = mobile ? `${esc(s.no)} · ${esc(s.short)}` : `<span class="toc-n">${esc(s.no)}</span>${esc(s.short)}`;
    return `<div class="toc-group"><a href="#${s.id}" data-toc-link>${label}</a>${subs}</div>`;
  }).join('\n');
}

function headCommon({ title, description, canonical, ogType, ogImage, jsonLd, site }) {
  site = site || {};
  const author = site.ownerName || '沈嘉辰';
  const favicon = cleanSrc(site.favicon || 'favicon.ico');
  const appleIcon = cleanSrc(site.appleIcon || 'favicon.jpg');
  const keywordsMeta = site.keywords ? `\n  <meta name="keywords" content="${esc(site.keywords)}">` : '';
  const themeLight = site.themeLightColor || '#efe9de';
  const defaultTheme = (site.defaultTheme === 'light' || site.defaultTheme === 'dark') ? site.defaultTheme : 'auto';
  return `<meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="${esc(themeLight)}" id="theme-color-meta">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description || '')}">${keywordsMeta}
  <meta name="author" content="${esc(author)}">
  <link rel="canonical" href="${esc(canonical)}">
  <link rel="icon" href="${esc(favicon)}">
  <link rel="apple-touch-icon" href="${esc(appleIcon)}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description || '')}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description || '')}">
  <meta name="twitter:image" content="${esc(ogImage)}">
  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
  <script>(function(){try{var m='${defaultTheme}';var t=null;try{t=localStorage.getItem('cat-diary-theme');}catch(e){}if(t!=='dark'&&t!=='light')t=null;var dark=t?t==='dark':(m==='dark'||(m!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches));var r=document.documentElement;r.setAttribute('data-theme',dark?'dark':'light');var meta=document.getElementById('theme-color-meta');if(meta)meta.setAttribute('content',dark?(r.getAttribute('data-dark-color')||'#211b19'):(r.getAttribute('data-light-color')||'#efe9de'));}catch(e){}})();</script>
  <link rel="preconnect" href="https://miaoda.feishu.cn" crossorigin>
  <link rel="stylesheet" href="https://miaoda.feishu.cn/fonts/css2?family=Noto+Serif+SC:wght@500;600;700&family=Noto+Sans+SC:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;1,500&display=swap">
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="custom.css">`;
}

function copyrightHtml(raw) {
  const s = String(raw == null ? '' : raw);
  if (!s.trim()) return '';
  const yr = `<span data-year>${new Date().getFullYear()}</span>`;
  if (s.includes('{year}')) return esc(s).replace(/\{year\}/g, yr);
  return `© ${yr} ${esc(s)}`;
}

function defaultFooterLinks(site) {
  const mail = ((site.socials || []).find(s => String(s.href || '').startsWith('mailto:')) || {}).href || 'mailto:hello@example.com';
  return [{ text: '说明书', href: 'manual.html', enText: 'Manual' }, { text: 'Email', href: mail, enText: 'Email' }];
}

function tipDialogHtml(site) {
  const img = safeHref(site.tipImage || 'thankyou.jpg');
  const title = site.tipTitle == null ? '心意收到啦！' : site.tipTitle;
  const text = site.tipText == null ? '赞赏码只是放着玩的，看到千万别转～' : site.tipText;
  return `<dialog class="tip-dialog" id="tip-dialog" aria-labelledby="tip-title">
    <div class="tip-inner">
      <form method="dialog"><button class="tip-close" type="submit" aria-label="关闭">×</button></form>
      <h2 id="tip-title" data-i18n="tipTitle">${esc(title)}</h2>
      <p data-i18n="tipText">${esc(text)}</p>
      <img src="${esc(cleanSrc(img))}" alt="${esc(title || '赞赏二维码')}" loading="lazy">
    </div>
  </dialog>`;
}

function pageShell({ bodyClass, activePage, site, mainHtml, headHtml, extraScript = '' }) {
  const edgeHome = activePage === 'home' ? ' aria-current="page"' : '';
  const edgeManual = activePage === 'manual' ? ' aria-current="page"' : '';
  const brand = resolveCatSvg(site.brandIcon, 'cat/1.svg');
  const ui = site.ui || {};
  const defaultTheme = (site.defaultTheme === 'light' || site.defaultTheme === 'dark') ? site.defaultTheme : 'auto';
  const copyRaw = site.copyrightText == null ? (site.brand || '') : String(site.copyrightText);
  const copyInner = copyrightHtml(copyRaw);
  const hasCopy = !!copyInner;
  const hasFt = String(site.footerText || '').trim().length > 0;
  const icpText = String(site.icpText || '').trim();
  const flList = (Array.isArray(site.footerLinks) ? site.footerLinks : defaultFooterLinks(site)).filter(f => f && (f.text || f.href));
  const flHtml = flList.map((f, i) => {
    const href = safeHref(f.href || '#');
    return `<a href="${esc(href)}"${externalAttrs(href)} data-fl-idx="${i}"><span data-fl-text>${esc(f.text || '')}</span></a>`;
  }).join('');
  const icpHtml = icpText ? `<a href="${esc(safeHref(site.icpUrl || 'https://beian.miit.gov.cn/'))}" target="_blank" rel="noopener noreferrer">${esc(icpText)}</a>` : '';
  const footLinksHtml = (flHtml || icpHtml) ? `<span class="cat-foot-links">${icpHtml}${flHtml}</span>` : '';
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${defaultTheme === 'dark' ? 'dark' : 'light'}" data-default-theme="${defaultTheme}" data-light-color="${esc(site.themeLightColor || '#efe9de')}" data-dark-color="${esc(site.themeDarkColor || '#211b19')}">
<head>
  ${headHtml}
</head>
<body class="${bodyClass}">
  <a class="skip-link" href="#main-content" data-i18n="skipLink">${esc(ui.skipLink || '跳到正文')}</a>
  <div class="cat-desk">
    <div class="cat-book">
      <nav class="cat-edge-tabs" aria-label="页面导航">
        <a href="index.html"${edgeHome} data-i18n="tabHome">${esc(ui.tabHome || '首页')}</a>
        <a href="manual.html"${edgeManual} data-i18n="tabManual">${esc(ui.tabManual || '说明书')}</a>
      </nav>
      <header class="cat-head">
        <a class="cat-brand" href="index.html"><img class="cat-brand-icon" src="${brand.src}" alt="" width="28" height="28" data-cat-svg="1"${brand.random ? ' data-random-cat="1"' : ''}><span>${esc(site.brand || '沈嘉辰的猫咪日记')}</span></a>
        <div class="cat-head-right">
          <span class="cat-diary-no">${esc(site.diaryNo || 'DIARY NO. 2026')}</span>
          ${bodyClass === 'page-home' && site.en && site.en.enabled ? `<button type="button" class="cat-ctrl" id="lang-toggle" aria-label="Switch to English">${esc(site.en.buttonText || 'EN')}</button>` : ''}
          <button type="button" class="cat-ctrl" id="theme-toggle" aria-label="切换到深色手帐">
            <svg class="cat-moon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
            <svg class="cat-sun" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
          </button>
        </div>
      </header>
      ${mainHtml}
      <footer class="cat-foot"${(hasCopy || hasFt || footLinksHtml) ? '' : ' hidden'}>
        <span id="footer-copy-wrap"${hasCopy ? '' : ' hidden'}><span data-copyright>${copyInner}</span><span id="footer-sep"${hasCopy && hasFt ? '' : ' hidden'}> · </span></span><span id="footer-text" data-i18n="footerText"${hasFt ? '' : ' hidden'}>${esc(site.footerText || '')}</span>${footLinksHtml}
      </footer>
    </div>
  </div>
  ${tipDialogHtml(site)}
  ${extraScript}
  <script src="script.js"></script>
</body>
</html>`;
}

function renderHomePage(site) {
  const baseUrl = String(site.url || 'https://example.com').replace(/\/+$/, '');
  const hero = site.hero || {};
  const imgAbs = p => /^https?:\/\//i.test(p || '') ? p : `${baseUrl}/${String(p || 'favicon.jpg').replace(/^\.\//, '')}`;
  const socials = (site.socials || []).filter(s => s && (s.tip || s.href));
  const emailHref = (socials.find(s => String(s.href || '').startsWith('mailto:')) || {}).href || '';
  const sameAsLinks = socials.map(s => s.href).filter(h => /^https?:\/\//i.test(h || ''));
  const personLd = {
    '@type': 'Person',
    name: site.ownerName || '沈嘉辰',
    url: baseUrl + '/',
    image: imgAbs(hero.mainPhoto || 'favicon.jpg'),
    description: site.homeDescription
  };
  if (Array.isArray(site.ownerAltNames) && site.ownerAltNames.length) personLd.alternateName = site.ownerAltNames;
  if (emailHref) personLd.email = emailHref;
  if (sameAsLinks.length) personLd.sameAs = sameAsLinks;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: site.homeTitle,
    url: baseUrl + '/',
    inLanguage: 'zh-CN',
    mainEntity: personLd
  };

  const socialsHtml = socials.map((s, i) => {
    const href = s.tip ? safeHref(s.href || site.tipImage || 'thankyou.jpg') : safeHref(s.href);
    const tipAttr = s.tip ? ' data-tip' : '';
    return `<a class="cat-social-link" href="${esc(href)}"${externalAttrs(href)}${tipAttr} data-social-idx="${i}"><span data-s-label>${esc(s.label || '')}</span></a>`;
  }).join('\n          ');

  const links = Array.isArray(site.links) ? site.links : [];
  function renderTicket(item, idx, isFeature) {
    const cls = (isFeature ? 'cat-ticket cat-ticket-feature' : 'cat-ticket') + (item.highlight ? ' is-hl' : '') + (item.disabled ? ' is-off' : '');
    const stubInner = isFeature ? '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5V4l4.5 3.2h7L20 4v6.5"/><path d="M4 10.5c-.8 5.8 2.2 9.5 8 9.5s8.8-3.7 8-9.5"/><circle cx="9" cy="12.5" r=".7" fill="currentColor" stroke="none"/><circle cx="15" cy="12.5" r=".7" fill="currentColor" stroke="none"/><path d="M10.8 15c.6.6 1.8.6 2.4 0"/></svg>' : pad2(idx + 1);
    const inner = `<div class="cat-stub">${stubInner}</div><div class="cat-ticket-body"><h3 data-l-title>${esc(item.title)}</h3><p data-l-desc>${esc(item.desc || '')}</p></div>`;
    if (item.disabled) {
      return `<div class="${cls}" data-link-idx="${idx}">${inner}<span class="cat-soon">${esc(item.badge || '筹备中')}</span></div>`;
    }
    const href = safeHref(item.href || '#');
    return `<a class="${cls}" href="${esc(href)}"${externalAttrs(href)} data-link-idx="${idx}">${inner}<span class="cat-go" aria-hidden="true">${/^https?:/i.test(href) ? '↗' : '→'}</span></a>`;
  }
  const regularTickets = links.map((item, idx) => ({ item, idx })).filter(x => !x.item.separate).map(x => renderTicket(x.item, x.idx, false)).join('\n          ');
  const featureTickets = links.map((item, idx) => ({ item, idx })).filter(x => x.item.separate).map(x => renderTicket(x.item, x.idx, true)).join('\n          ');
  const featuredHtml = featureTickets ? `<div class="cat-featured-wrap">${featureTickets}</div>` : '';

  const subPhotoHtml = hero.showSubPhoto !== false && hero.subPhoto
    ? `<div class="cat-pola-sub"><span class="cat-tape cat-tape-butter"></span><img src="${esc(cleanSrc(hero.subPhoto))}" alt="${esc(hero.subCaption || '猫咪照片')}" loading="lazy" decoding="async"><p data-i18n="subCaption">${esc(hero.subCaption || '')}</p></div>`
    : '';

  const doodle = resolveCatSvg(hero.doodleCat || 'random', 'cat/19.svg');
  const doodleHtml = hero.showDoodle !== false
    ? `<img class="cat-doodle" src="${esc(doodle.src)}" alt="" aria-hidden="true" data-cat-svg="1"${doodle.random ? ' data-random-cat="1"' : ''}><svg class="cat-arrow-doodle" viewBox="0 0 80 60" fill="none" stroke="#c96f7b" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 8c26 2 40 18 36 40"/><path d="m34 41 8 8 7-9"/></svg>`
    : '';

  const mainHtml = `<main class="cat-home" id="main-content">
        <section class="cat-hero" aria-labelledby="hero-title">
          <div class="cat-copy cat-rise">
            <div class="cat-date-ticket" data-i18n="heroDate">${esc(hero.dateLabel || '')}</div>
            <h1 class="cat-hero-title" id="hero-title" data-i18n-html="heroTitle">${escLines(hero.title || '')}</h1>
            <p class="cat-bio" data-i18n="heroBio">${esc(hero.bio || '')}</p>
            <div class="cat-labels" data-labels>${(hero.labels || []).map(l => `<span>${esc(l)}</span>`).join('')}</div>
            <div class="cat-socials">${socialsHtml}</div>
          </div>
          <div class="cat-collage${hero.showSubPhoto === false ? ' no-sub' : ''}">
            <div class="cat-pola-main"><span class="cat-tape"></span><img src="${esc(cleanSrc(hero.mainPhoto || 'favicon.jpg'))}" alt="${esc(hero.mainPhotoAlt || '头像')}" fetchpriority="high" decoding="async"><p data-i18n="mainCaption">${esc(hero.mainCaption || '')}</p></div>
            ${subPhotoHtml}
            ${doodleHtml}
          </div>
        </section>

        <section class="cat-tickets" aria-labelledby="links-heading">
          <div class="cat-sec-head"><h2 id="links-heading" data-i18n="linksHeader">${esc(site.linksHeader || '今日导航')}</h2><span data-i18n="linksSub">${esc(site.linksSub || '')}</span></div>
          <div class="cat-ticket-grid">
          ${regularTickets}
          </div>
          ${featuredHtml}
        </section>
      </main>`;

  const en = site.en || {};
  const ui = site.ui || {};
  const tipTitle = site.tipTitle == null ? '心意收到啦！' : site.tipTitle;
  const tipText = site.tipText == null ? '赞赏码只是放着玩的，看到千万别转～' : site.tipText;
  const copyrightRaw = site.copyrightText == null ? (site.brand || '') : String(site.copyrightText);
  const flList = (Array.isArray(site.footerLinks) ? site.footerLinks : defaultFooterLinks(site)).filter(f => f && (f.text || f.href));
  const dict = {
    zh: {
      heroDate: hero.dateLabel || '', heroTitle: hero.title || '', heroBio: hero.bio || '',
      labels: hero.labels || [], mainCaption: hero.mainCaption || '', subCaption: hero.subCaption || '',
      linksHeader: site.linksHeader || '', linksSub: site.linksSub || '',
      links: links.map(l => ({ title: l.title || '', desc: l.desc || '' })),
      socials: socials.map(s => ({ label: s.label || '' })),
      fl: flList.map(f => f.text || ''),
      tabHome: ui.tabHome || '首页', tabManual: ui.tabManual || '说明书', skipLink: ui.skipLink || '跳到正文',
      footerText: site.footerText || '', copyrightText: copyrightRaw,
      tipTitle, tipText, tipLabel: (socials.find(s => s.tip) || {}).label || '赞赏'
    },
    en: {
      heroDate: en.heroDate || hero.dateLabel || '', heroTitle: en.heroTitle || hero.title || '', heroBio: en.heroBio || hero.bio || '',
      labels: en.heroLabels || hero.labels || [], mainCaption: en.mainCaption || hero.mainCaption || '', subCaption: en.subCaption || hero.subCaption || '',
      linksHeader: en.linksHeader || site.linksHeader || '', linksSub: en.linksSub || site.linksSub || '',
      links: links.map(l => ({ title: l.enTitle || l.title || '', desc: l.enDesc || l.desc || '' })),
      socials: socials.map(s => ({ label: s.enLabel || (s.tip && en.tipLabel) || s.label || '' })),
      fl: flList.map(f => f.enText || f.text || ''),
      tabHome: en.navHome || ui.tabHome || '首页', tabManual: en.navManual || ui.tabManual || '说明书', skipLink: en.skipLink || 'Skip to content',
      footerText: en.footerText != null ? en.footerText : (site.footerText || ''),
      copyrightText: en.copyrightText != null ? en.copyrightText : copyrightRaw,
      tipTitle: en.tipTitle || tipTitle, tipText: en.tipText || tipText, tipLabel: en.tipLabel || 'Tip',
      langBtnZh: en.buttonText || 'EN', langBtnEn: en.buttonBack || '中'
    }
  };

  const headHtml = headCommon({
    title: site.homeTitle, description: site.homeDescription, canonical: baseUrl + '/', ogType: 'profile',
    ogImage: imgAbs(site.ogImage || hero.mainPhoto || 'favicon.jpg'), jsonLd, site
  });
  return pageShell({
    bodyClass: 'page-home', activePage: 'home', site, mainHtml, headHtml,
    extraScript: `<script type="application/json" id="i18n-data">${JSON.stringify(dict).replace(/</g, '\\u003c')}</script>`
  });
}

function renderManualPage(site, manual) {
  const baseUrl = String(site.url || 'https://example.com').replace(/\/+$/, '');
  const sections = buildManualModel(manual);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', name: manual.title || site.manualSeoTitle, url: baseUrl + '/manual.html',
        description: site.manualSeoDescription, inLanguage: 'zh-CN',
        isPartOf: { '@type': 'WebSite', name: site.homeTitle, url: baseUrl + '/' },
        author: { '@type': 'Person', name: site.ownerName || '沈嘉辰', url: baseUrl + '/' }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: (site.ui && site.ui.tabHome) || '首页', item: baseUrl + '/' },
          { '@type': 'ListItem', position: 2, name: manual.title || '个人说明书', item: baseUrl + '/manual.html' }
        ]
      }
    ]
  };

  const tocDesktop = renderTocLinks(sections, false);
  const tocMobile = renderTocLinks(sections, true);
  const sectionsHtml = sections.map(s => {
    const sub = s.sub ? `<span class="cat-h2-sub">${esc(s.sub)}</span>` : '';
    return `<section class="cat-msec" id="${s.id}" aria-label="${esc(s.short)}"><h2><span class="cat-h2-num">${s.no}</span><span>${esc(shortTitle(s.title))}</span>${sub}</h2>\n${s.blocksHtml}</section>`;
  }).join('\n');

  const mainHtml = `<main class="cat-manual" id="main-content">
        <header class="cat-m-header">
          <span class="cat-m-tag">${esc(manual.tag || 'PERSONAL MANUAL')}</span>
          <h1>${esc(manual.title || '个人说明书')}</h1>
          <p class="cat-m-sub">${esc(manual.subtitle || '')}</p>
          ${manual.updated ? `<p class="cat-m-updated">${esc(manual.updatedPrefix == null ? '最后更新：' : manual.updatedPrefix)}${esc(manual.updated)}</p>` : ''}
        </header>
        <div class="cat-manual-grid">
          <aside class="cat-toc" aria-label="说明书目录">
            <p class="cat-toc-title">${esc(manual.tocTitle || '本页目录')}</p>
            ${tocDesktop}
            <div class="cat-toc-home"><a href="index.html">${esc(manual.backHomeText == null ? '← 返回首页' : manual.backHomeText)}</a></div>
          </aside>
          <div>
            <details class="cat-mobile-toc">
              <summary>${esc(manual.tocMobileSummary || ((manual.tocTitle || '本页目录') + ' · 点击展开'))}</summary>
              <div class="cat-mobile-toc-body">${tocMobile}</div>
            </details>
            <article class="cat-article">
              ${sectionsHtml}
              <div class="cat-man-end"><a href="index.html">${esc(manual.endBackText == null ? '← 返回首页看看其他角落' : manual.endBackText)}</a><a href="#main-content" data-scroll-top>${esc(manual.backTopText == null ? '回到顶部 ↑' : manual.backTopText)}</a></div>
            </article>
          </div>
        </div>
      </main>`;

  const ogImgRaw = cleanSrc(site.ogImage || (site.hero && site.hero.mainPhoto) || 'favicon.jpg');
  const headHtml = headCommon({
    title: site.manualSeoTitle || manual.title, description: site.manualSeoDescription,
    canonical: baseUrl + '/manual.html', ogType: 'article',
    ogImage: /^https?:\/\//i.test(ogImgRaw) ? ogImgRaw : `${baseUrl}/${ogImgRaw.replace(/^\.\//, '')}`, jsonLd, site
  });
  return pageShell({ bodyClass: 'page-manual', activePage: 'manual', site, mainHtml, headHtml });
}

function toMarkdown(manual) {
  const lines = [`<!-- 本文件由 content.json 自动导出的纯文本阅读备份，日常修改请双击「网站管理」脚本打开编辑器。 -->`, '', `# ${manual.title || ''}`, '', `> ${manual.subtitle || ''}  `, `> 最后更新：${manual.updated || ''}`, ''];
  const inlineBack = s => String(s || '');
  for (const [i, sec] of (manual.sections || []).entries()) {
    lines.push(`## ${pad2(i)}. ${sec.title || ''}`, '');
    for (const b of (sec.blocks || [])) {
      if (b.type === 'p') lines.push(b.text || '', '');
      else if (b.type === 'quote') lines.push(`> ${b.text || ''}`, '');
      else if (b.type === 'h3') lines.push(`### ${b.text || ''}`, '');
      else if (b.type === 'list') lines.push(...(b.items || []).map((it, j) => `${b.ordered ? (j + 1) + '.' : '-'} ${it}`), '');
      else if (b.type === 'kv') { lines.push('**基本信息**', ''); (b.items || []).forEach(p => lines.push(`- **${p[0]}**：${p[1]}`)); lines.push(''); }
      else if (b.type === 'card') {
        lines.push(`### ${b.emoji ? b.emoji + ' ' : ''}${b.title || ''}`, '');
        if (b.text) lines.push(b.text, '');
        (b.photos || []).forEach(p => lines.push(`![${p.title || ''}](${p.src}) ${p.title || ''}：${p.desc || ''}`));
        lines.push('');
      } else if (b.type === 'gallery') {
        (b.photos || []).forEach(p => lines.push(`![${p.title || ''}](${p.src}) ${p.title || ''}：${p.desc || ''}`));
        lines.push('');
      } else if (b.type === 'sign') lines.push(`**${b.text || ''}**`, '');
    }
  }
  return lines.join('\n');
}

const ASSET_DIRS = ['cat', 'pic', 'uploads'];
const MEDIA_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.ico', '.avif', '.woff2', '.woff', '.ttf', '.mp3', '.mp4', '.css', '.js']);

function toPosix(p) { return p.split(sep).join(posix.sep); }

async function walkFiles(dir, skipJunk = true) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    if (skipJunk && isJunkName(ent.name)) continue;
    const full = join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walkFiles(full)));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

/** 把 HTML / CSS 里引用的本地静态文件相对路径抽出来（返回相对于网站根的正斜杠路径） */
export function extractLocalRefs(htmlOrCss) {
  const refs = new Set();
  const reSrc = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = reSrc.exec(htmlOrCss))) refs.add(m[1]);
  const reUrl = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
  while ((m = reUrl.exec(htmlOrCss))) refs.add(m[1]);
  const clean = [];
  for (const raw of refs) {
    const s = String(raw || '').trim();
    if (!s || /^(https?:|\/\/|mailto:|tel:|data:|blob:|javascript:|#)/i.test(s)) continue;
    const p = cleanSrc(s.split('#')[0].split('?')[0]);
    if (!p || p.includes('\0') || p.split('/').includes('..')) continue;
    clean.push(p);
  }
  return [...new Set(clean)];
}

export async function buildSite(rootDir = DEFAULT_ROOT) {
  rootDir = resolve(rootDir);
  const raw = await readFile(join(rootDir, 'content.json'), 'utf8');
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !data.site || !data.manual) throw new Error('content.json 缺少 site 或 manual 字段');
  if (!Array.isArray(data.manual.sections)) data.manual.sections = [];
  const site = data.site;
  const manual = data.manual;
  const baseUrl = String(site.url || 'https://example.com').replace(/\/+$/, '');

  const distDir = join(rootDir, 'dist');
  await mkdir(distDir, { recursive: true });
  const expected = new Set(['index.html', 'manual.html', 'about.html', 'sitemap.xml', 'robots.txt', 'custom.css']);
  await writeAtomic(join(distDir, 'custom.css'), '/* 自定义 CSS：在可视化编辑器「页脚、网站与 SEO → 外观微调与自定义 CSS」里修改，随保存自动更新 */\n' + (site.customCss || '') + '\n');

  await writeAtomic(join(distDir, 'index.html'), renderHomePage(site));
  await writeAtomic(join(distDir, 'manual.html'), renderManualPage(site, manual));

  const aboutHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>页面已合并 · 正在前往个人说明书</title>
  <link rel="canonical" href="${esc(baseUrl)}/manual.html">
  <meta http-equiv="refresh" content="0; url=manual.html">
  <meta name="robots" content="noindex, follow">
  <link rel="stylesheet" href="style.css">
</head>
<body class="page-manual"><main class="cat-manual" style="max-width:560px;margin:12vh auto;text-align:center"><div class="cat-book" style="padding:36px"><h1 style="font-family:var(--serif)">「关于我」已并入个人说明书</h1><p>正在为你跳转，若没有自动跳转请点下面按钮。</p><p><a class="cat-social-link" href="manual.html">前往个人说明书 →</a></p></div></main><script>location.replace('manual.html');</script></body>
</html>`;
  await writeAtomic(join(distDir, 'about.html'), aboutHtml);

  const today = new Date().toISOString().slice(0, 10);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${esc(baseUrl)}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>${esc(baseUrl)}/manual.html</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.9</priority></url>
</urlset>
`;
  await writeAtomic(join(distDir, 'sitemap.xml'), sitemap);
  await writeAtomic(join(distDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
  await writeAtomic(join(rootDir, 'backups', 'manual.md'), toMarkdown(manual));

  // 1) static/ 下的所有文件原样映射到 dist/ 根（style.css / script.js / favicon 等）
  const staticDir = join(rootDir, 'static');
  for (const f of await walkFiles(staticDir)) {
    const rel = toPosix(relative(staticDir, f));
    const dst = join(distDir, rel);
    await mkdir(dirname(dst), { recursive: true });
    await cp(f, dst);
    expected.add(rel);
  }

  // 2) 图片目录 cat/ pic/ uploads/ 原样映射到 dist/ 同名目录
  for (const d of ASSET_DIRS) {
    for (const f of await walkFiles(join(rootDir, d))) {
      const rel = toPosix(relative(rootDir, f));
      const dst = join(distDir, rel);
      await mkdir(dirname(dst), { recursive: true });
      await cp(f, dst);
      expected.add(rel);
    }
  }

  // 3) 兜底：HTML / CSS 额外引用的本地媒体或静态文件（例如用户把图放在自定义 images/ 目录）
  const htmlText = await Promise.all(['index.html', 'manual.html', 'about.html'].map(n => readFile(join(distDir, n), 'utf8')));
  const cssText = existsSync(join(distDir, 'style.css')) ? await readFile(join(distDir, 'style.css'), 'utf8') : '';
  const allRefs = [...new Set([...htmlText.flatMap(extractLocalRefs), ...extractLocalRefs(cssText)])];
  for (const rel of allRefs) {
    const ext = posix.extname(rel).toLowerCase();
    if (rel.startsWith('dist/') || rel.startsWith('tools/') || rel.startsWith('editor/') || rel.startsWith('backups/')) continue;
    if (expected.has(rel)) continue;
    const srcAbs = join(rootDir, rel);
    if (existsSync(srcAbs) && (await stat(srcAbs)).isFile() && (MEDIA_EXT.has(ext) || ext === '.txt')) {
      const dst = join(distDir, rel);
      await mkdir(dirname(dst), { recursive: true });
      await cp(srcAbs, dst);
      expected.add(rel);
    }
  }

  // 4) 清理 dist/ 中本次未生成的残留文件（旧上传图、旧文件、系统垃圾文件），保证 dist 永远干净
  for (const f of await walkFiles(distDir, false)) {
    const rel = toPosix(relative(distDir, f));
    if (!expected.has(rel) || isJunkName(rel)) await rm(f, { force: true });
  }
  async function pruneEmptyDirs(dir) {
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const full = join(dir, ent.name);
      await pruneEmptyDirs(full);
      const rest = await readdir(full);
      if (!rest.length) await rm(full, { recursive: true, force: true });
    }
  }
  await pruneEmptyDirs(distDir);

  // 5) 死链自检：HTML 里引用的每个本地文件是否都在 dist 产物中
  const missing = [];
  for (let i = 0; i < 3; i++) {
    for (const ref of extractLocalRefs(htmlText[i])) {
      if (!expected.has(ref) && !missing.some(x => x.ref === ref)) missing.push({ page: i === 0 ? 'index.html' : i === 1 ? 'manual.html' : 'about.html', ref });
    }
  }

  // 6) 统一产物权限：文件 0644、目录 0755（防止源文件带 0600 导致部分服务器上传后 403；exFAT 等不支持时自动跳过）
  async function normalizePerms(dir) {
    for (const ent of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        await normalizePerms(full);
        try { await chmod(full, 0o755); } catch {}
      } else if (ent.isFile()) {
        try { await chmod(full, 0o644); } catch {}
      }
    }
    try { await chmod(dir, 0o755); } catch {}
  }
  await normalizePerms(distDir);

  return { sections: manual.sections.length, homeTitle: site.homeTitle, distDir, fileCount: expected.size, missing };
}

function isMain() {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
}
if (isMain()) {
  const idx = process.argv.indexOf('--root');
  const rootArg = idx !== -1 && process.argv[idx + 1] ? resolve(process.argv[idx + 1]) : DEFAULT_ROOT;
  buildSite(rootArg).then(r => {
    console.log(`✓ 已生成纯网站成品到 dist/（${r.fileCount} 个文件，${r.sections} 个章节）`);
    console.log(`  上传网站时只需上传 dist/ 文件夹里的全部内容。`);
    if (r.missing.length) {
      console.log('');
      console.log('⚠️  注意：页面里引用了以下找不到的本地文件，请检查路径是否写对：');
      r.missing.forEach(m => console.log(`   - ${m.page} -> ${m.ref}`));
    }
  }).catch(err => { console.error('生成失败：', err.message); process.exit(1); });
}
