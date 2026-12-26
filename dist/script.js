/* AboutZane · 猫咪日记：渐进增强（正文和目录均已在静态 HTML 中） */
(function () {
  'use strict';
  var root = document.documentElement;

  function getStored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setStored(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* 猫咪 SVG：始终用原版配色；随机款只初始化一次（切换亮暗不重新换猫，深色底托由 CSS 处理） */
  function syncCatSvgs() {
    var items = Array.prototype.slice.call(document.querySelectorAll('img[data-cat-svg]'));
    var used = [];
    items.forEach(function (img) {
      if (img.getAttribute('data-random-cat') === '1' && !img.getAttribute('data-random-init')) {
        var n = Math.floor(Math.random() * 20) + 1;
        if (items.length < 5 && used.indexOf(n) !== -1) n = (n % 20) + 1;
        used.push(n);
        img.setAttribute('src', 'cat/' + n + '.svg');
        img.setAttribute('data-random-init', '1');
      }
    });
  }

  /* 主题：默认跟随系统深浅色（auto），手动点击记忆访客选择，双击按钮恢复跟随系统 */
  var themeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function defaultThemeMode() {
    var m = root.getAttribute('data-default-theme');
    return (m === 'light' || m === 'dark') ? m : 'auto';
  }
  function explicitThemePref() {
    var v = getStored('cat-diary-theme');
    return (v === 'light' || v === 'dark') ? v : null;
  }
  function resolveAutoTheme() {
    var m = defaultThemeMode();
    if (m === 'light' || m === 'dark') return m;
    return (themeMq && themeMq.matches) ? 'dark' : 'light';
  }
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    var meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', t === 'dark' ? (root.getAttribute('data-dark-color') || '#211b19') : (root.getAttribute('data-light-color') || '#efe9de'));
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-label', t === 'dark' ? '切换到浅色手帐' : '切换到深色手帐');
      btn.setAttribute('title', t === 'dark' ? '当前深色 · 点击切浅色（双击恢复跟随系统）' : '当前浅色 · 点击切深色（双击恢复跟随系统）');
    }
    syncCatSvgs();
  }
  applyTheme(explicitThemePref() || resolveAutoTheme());
  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      setStored('cat-diary-theme', next);
    });
    themeBtn.addEventListener('dblclick', function () {
      try { localStorage.removeItem('cat-diary-theme'); } catch (e) {}
      applyTheme(resolveAutoTheme());
    });
  }
  if (themeMq) {
    var onSystemThemeChange = function () {
      if (!explicitThemePref()) applyTheme(resolveAutoTheme());
    };
    if (typeof themeMq.addEventListener === 'function') themeMq.addEventListener('change', onSystemThemeChange);
    else if (typeof themeMq.addListener === 'function') themeMq.addListener(onSystemThemeChange);
  }

  /* 首页中英切换（只改文字，正文默认已在 HTML） */
  var dictEl = document.getElementById('i18n-data');
  if (dictEl && document.body.classList.contains('page-home')) {
    var dict = {};
    try { dict = JSON.parse(dictEl.textContent); } catch (e) {}
    var lang = getStored('cat-diary-lang') === 'en' ? 'en' : 'zh';
    var langBtn = document.getElementById('lang-toggle');

    function applyLang(mode) {
      lang = mode === 'en' && dict.en ? 'en' : 'zh';
      root.setAttribute('lang', lang === 'en' ? 'en' : 'zh-CN');
      var d = lang === 'en' ? dict.en : dict.zh;

      document.querySelectorAll('[data-i18n]').forEach(function (el) {
        var key = el.getAttribute('data-i18n');
        if (d[key] != null) el.textContent = d[key];
      });
      document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
        var key = el.getAttribute('data-i18n-html');
        if (d[key] != null) el.innerHTML = escHtml(d[key]).replace(/\n/g, '<br>');
      });
      document.querySelectorAll('[data-labels]').forEach(function (box) {
        var arr = d.labels || [];
        box.innerHTML = arr.map(function (t) { return '<span>' + escHtml(t) + '</span>'; }).join('');
      });
      document.querySelectorAll('[data-link-idx]').forEach(function (card) {
        var idx = Number(card.getAttribute('data-link-idx'));
        var item = (d.links || [])[idx];
        if (!item) return;
        var title = card.querySelector('[data-l-title]');
        var desc = card.querySelector('[data-l-desc]');
        if (title) title.textContent = item.title || '';
        if (desc) desc.textContent = item.desc || '';
      });
      document.querySelectorAll('[data-social-idx]').forEach(function (el) {
        var idx = Number(el.getAttribute('data-social-idx'));
        var item = (d.socials || [])[idx];
        var lbl = el.querySelector('[data-s-label]');
        if (item && lbl) lbl.textContent = item.label || '';
      });
      document.querySelectorAll('[data-fl-idx]').forEach(function (el) {
        var idx = Number(el.getAttribute('data-fl-idx'));
        var item = (d.fl || [])[idx];
        var lbl = el.querySelector('[data-fl-text]');
        if (item != null && lbl) lbl.textContent = item;
      });
      var year = new Date().getFullYear();
      function copyHtml(tpl) {
        var s = String(tpl == null ? '' : tpl);
        if (!s.replace(/\s/g, '')) return '';
        var yr = '<span data-year>' + year + '</span>';
        return s.indexOf('{year}') !== -1 ? escHtml(s).replace(/\{year\}/g, yr) : '© ' + yr + ' ' + escHtml(s);
      }
      var copyWrap = document.getElementById('footer-copy-wrap');
      var copyEl = document.querySelector('[data-copyright]');
      var sepEl = document.getElementById('footer-sep');
      var ftEl = document.getElementById('footer-text');
      if (copyWrap && copyEl) {
        var cHtml = copyHtml(d.copyrightText);
        var hasC = !!cHtml, hasF = !!String(d.footerText || '').trim();
        copyEl.innerHTML = cHtml;
        copyWrap.hidden = !hasC;
        if (sepEl) sepEl.hidden = !(hasC && hasF);
        if (ftEl) ftEl.hidden = !hasF;
      }
      if (langBtn) {
        var enCfg = dict.en || {};
        langBtn.textContent = lang === 'zh' ? (enCfg.langBtnZh || 'EN') : (enCfg.langBtnEn || '中');
        langBtn.setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换到中文');
      }
    }

    applyLang(lang);
    if (langBtn) {
      langBtn.addEventListener('click', function () {
        var next = lang === 'zh' ? 'en' : 'zh';
        setStored('cat-diary-lang', next);
        applyLang(next);
      });
    }
  }

  /* 赞赏弹窗（无 JS 时直接打开二维码图片） */
  var tipDialog = document.getElementById('tip-dialog');
  document.querySelectorAll('[data-tip]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (!tipDialog || typeof tipDialog.showModal !== 'function') return;
      e.preventDefault();
      tipDialog.showModal();
    });
  });
  if (tipDialog) {
    tipDialog.addEventListener('click', function (e) {
      if (e.target !== tipDialog) return;
      var r = tipDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) tipDialog.close();
    });
  }

  /* 说明书目录跳转与滚动监听：
     - 距离自适应缓动滑动（最长约 0.62s，不长距离磨滚也不生硬瞬移），滚轮/触摸可随时接管
     - 滑动期间锁定高亮到目标项；目录框自动平滑跟随当前章节，保持在舒适可视区内
     - 移动端先收起目录再测量落点，支持浏览器前进后退 */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('[data-toc-link]'));
  var jumpLinks = Array.prototype.slice.call(document.querySelectorAll('.cat-toc a[href^="#"], .cat-mobile-toc a[href^="#"], a[data-scroll-top]'));
  var tocBox = document.querySelector('.cat-toc');
  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var spyLock = false;
  var animId = 0;
  var tocAnimId = 0;
  var tocHoldUntil = 0;
  var lastActiveHref = null;
  var userInteracted = false;
  var ticking = false;
  var ids = [];
  tocLinks.forEach(function (a) {
    var id = decodeURIComponent((a.getAttribute('href') || '').replace(/^#/, ''));
    if (id && ids.indexOf(id) < 0) ids.push(id);
  });

  function getPad() {
    return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 28;
  }
  function isVisibleEl(el) {
    return !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  }
  function maxScroll() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }
  function clampTop(top) {
    return Math.min(Math.max(0, top), maxScroll());
  }
  function targetTopOf(el) {
    return clampTop(window.scrollY + el.getBoundingClientRect().top - getPad());
  }
  function cancelAnim() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = 0;
      document.documentElement.style.scrollBehavior = '';
    }
  }
  function jumpInstant(top) {
    cancelAnim();
    var htmlEl = document.documentElement;
    var prev = htmlEl.style.scrollBehavior;
    htmlEl.style.scrollBehavior = 'auto';
    window.scrollTo(0, top);
    htmlEl.style.scrollBehavior = prev;
  }
  function animateTo(top, instant, done) {
    cancelAnim();
    var from = window.scrollY;
    var dist = top - from;
    if (reducedMotion || instant || Math.abs(dist) < 2) {
      jumpInstant(top);
      if (done) done();
      return;
    }
    var duration = Math.min(620, Math.max(280, 240 + Math.abs(dist) * 0.14));
    var start = null;
    document.documentElement.style.scrollBehavior = 'auto';
    function step(ts) {
      if (!animId) return;
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      var ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      window.scrollTo(0, from + dist * ease);
      if (p < 1) {
        animId = requestAnimationFrame(step);
      } else {
        animId = 0;
        document.documentElement.style.scrollBehavior = '';
        jumpInstant(top);
        if (done) done();
      }
    }
    animId = requestAnimationFrame(step);
  }

  function applyActiveHash(href) {
    tocLinks.forEach(function (a) {
      var active = a.getAttribute('href') === href;
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.cat-toc .toc-group').forEach(function (g) {
      var parent = g.querySelector(':scope > a');
      var subActive = g.querySelector('.toc-subs a.active');
      if (parent) parent.classList.toggle('is-parent-active', !!(subActive && !parent.classList.contains('active')));
    });
    if (href !== lastActiveHref) {
      lastActiveHref = href;
      followTocActive(false);
    }
  }

  /* 目录自动跟随正文阅读位置：只在当前高亮项快滑出舒适区时才平滑调整目录框，平时不抖动 */
  function cancelTocAnim() {
    if (tocAnimId) {
      cancelAnimationFrame(tocAnimId);
      tocAnimId = 0;
    }
  }
  function animateTocTo(top, instant) {
    cancelTocAnim();
    var maxT = Math.max(0, tocBox.scrollHeight - tocBox.clientHeight);
    top = Math.max(0, Math.min(maxT, top));
    var from = tocBox.scrollTop;
    var dist = top - from;
    if (reducedMotion || instant || Math.abs(dist) < 3) {
      tocBox.scrollTop = top;
      return;
    }
    var duration = Math.min(360, Math.max(160, 140 + Math.abs(dist) * 0.3));
    var start = null;
    function step(ts) {
      if (!tocAnimId) return;
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      var ease = 1 - Math.pow(1 - p, 3);
      tocBox.scrollTop = from + dist * ease;
      if (p < 1) {
        tocAnimId = requestAnimationFrame(step);
      } else {
        tocAnimId = 0;
        tocBox.scrollTop = top;
      }
    }
    tocAnimId = requestAnimationFrame(step);
  }
  function followTocActive(instant) {
    if (!tocBox || window.innerWidth <= 920) return;
    if (!instant && Date.now() < tocHoldUntil) return;
    var active = tocBox.querySelector('[data-toc-link].active');
    if (!active) return;
    var maxT = Math.max(0, tocBox.scrollHeight - tocBox.clientHeight);
    if (maxT <= 1) return;
    var boxRect = tocBox.getBoundingClientRect();
    var aRect = active.getBoundingClientRect();
    var viewTop = tocBox.scrollTop;
    var viewH = tocBox.clientHeight;
    var relTop = aRect.top - boxRect.top + viewTop;
    var relBottom = relTop + aRect.height;
    var margin = Math.min(92, Math.max(44, viewH * 0.17));
    var target = viewTop;
    if (relTop < viewTop + margin) {
      target = relTop - margin;
    } else if (relBottom > viewTop + viewH - margin) {
      target = relBottom - viewH + margin;
    } else {
      return;
    }
    target = Math.max(0, Math.min(maxT, target));
    if (Math.abs(target - viewTop) < 2) return;
    animateTocTo(target, instant);
  }

  function updateActive() {
    ticking = false;
    if (spyLock) return;
    var line = Math.min(200, window.innerHeight * 0.25);
    var current = '';
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el && isVisibleEl(el) && el.getBoundingClientRect().top <= line) current = id;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      for (var k = ids.length - 1; k >= 0; k--) {
        var lastEl = document.getElementById(ids[k]);
        if (lastEl && isVisibleEl(lastEl) && lastEl.getBoundingClientRect().top < window.innerHeight * 0.7) { current = ids[k]; break; }
      }
      if (!current && ids.length) {
        for (var m = ids.length - 1; m >= 0; m--) {
          var visEl = document.getElementById(ids[m]);
          if (visEl && isVisibleEl(visEl)) { current = ids[m]; break; }
        }
      }
    }
    /* 页面顶部还没滑到第一章时，默认高亮第一个章节，保证目录始终有跟随锚点 */
    if (!current && ids.length) current = ids[0];
    applyActiveHash(current ? '#' + current : '');
  }

  function requestSpy() {
    if (spyLock || ticking) return;
    ticking = true;
    requestAnimationFrame(updateActive);
  }

  function goToTarget(target, opts) {
    opts = opts || {};
    var top = target ? targetTopOf(target) : 0;
    var hrefHash = target ? '#' + target.id : '';
    if (!opts.keepHash) {
      if ((location.hash || '') !== hrefHash) {
        try { history.pushState(null, '', hrefHash || (location.pathname + location.search)); } catch (err) {}
      }
    }
    tocHoldUntil = 0;
    spyLock = true;
    applyActiveHash(hrefHash);
    followTocActive(!!opts.instant);
    animateTo(top, !!opts.instant, function () {
      spyLock = false;
      updateActive();
    });
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      try { target.focus({ preventScroll: true, focusVisible: false }); } catch (err) { try { target.focus({ preventScroll: true }); } catch (e2) {} }
    }
  }

  /* 桌面左侧目录：滚轮在目录上只滚目录不穿透正文；手动翻目录后短暂挂起自动跟随 1.6s，平时随正文智能跟随 */
  if (tocBox) {
    var holdTocAuto = function () {
      tocHoldUntil = Date.now() + 1600;
      cancelTocAnim();
    };
    tocBox.addEventListener('wheel', function (e) {
      if (window.innerWidth <= 920) return;
      var d = e.deltaY;
      if (e.deltaMode === 1) d *= 16;
      else if (e.deltaMode === 2) d *= window.innerHeight;
      e.preventDefault();
      holdTocAuto();
      var maxT = Math.max(0, tocBox.scrollHeight - tocBox.clientHeight);
      tocBox.scrollTop = Math.min(maxT, Math.max(0, tocBox.scrollTop + d));
    }, { passive: false });
    tocBox.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('a')) return;
      holdTocAuto();
    }, { passive: true });
  }

  jumpLinks.forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var href = a.getAttribute('href') || '';
      var target = null;
      if (!a.hasAttribute('data-scroll-top')) {
        if (href.charAt(0) !== '#') return;
        target = document.getElementById(decodeURIComponent(href.slice(1)));
        if (!target || !isVisibleEl(target)) return;
      }
      e.preventDefault();
      /* 先收起手机目录再算落点，避免上方高度塌陷导致滚过头 */
      var det = a.closest ? a.closest('details.cat-mobile-toc') : null;
      if (det && det.open) det.open = false;
      goToTarget(target);
    });
  });

  /* 暴露给单文件预览在切换首页/说明书视图后调用 */
  window.__catManualGo = function (id, instant) {
    var el = document.getElementById(decodeURIComponent(id || ''));
    if (!el || !isVisibleEl(el)) return false;
    goToTarget(el, { keepHash: true, instant: !!instant });
    return true;
  };

  if (tocLinks.length || jumpLinks.length) {
    if ('scrollRestoration' in history) {
      try { history.scrollRestoration = 'manual'; } catch (err) {}
    }
    window.addEventListener('scroll', requestSpy, { passive: true });
    window.addEventListener('resize', requestSpy, { passive: true });
    window.addEventListener('resize', function () { followTocActive(true); }, { passive: true });

    var onUserTakeOver = function () {
      userInteracted = true;
      if (animId) {
        cancelAnim();
        spyLock = false;
        requestSpy();
      }
    };
    window.addEventListener('wheel', onUserTakeOver, { passive: true });
    window.addEventListener('touchstart', onUserTakeOver, { passive: true });
    window.addEventListener('keydown', function (e) {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].indexOf(e.key) >= 0) onUserTakeOver();
    });
    window.addEventListener('mousedown', function (e) {
      if (!e.target.closest || !e.target.closest('.cat-toc, .cat-mobile-toc')) onUserTakeOver();
    });

    window.addEventListener('popstate', function () {
      var h = (location.hash || '').replace(/^#/, '');
      if (!h) {
        goToTarget(null, { keepHash: true, instant: true });
        return;
      }
      var el = document.getElementById(decodeURIComponent(h));
      if (!el || !isVisibleEl(el)) return; /* 预览页跨视图时交由预览脚本切视图 */
      goToTarget(el, { keepHash: true, instant: true });
    });
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace(/^#/, '');
      if (!h) return;
      var el = document.getElementById(decodeURIComponent(h));
      if (!el || !isVisibleEl(el)) return;
      if (Math.abs(targetTopOf(el) - window.scrollY) < 4) return;
      goToTarget(el, { keepHash: true });
    });

    /* 首次带 #锚点 打开或刷新：等图片/字体稳定后无声校正一次落点（用户已手动滚动则不动） */
    var settleInitialHash = function () {
      if (userInteracted) return;
      var h = (location.hash || '').replace(/^#/, '');
      if (!h) return;
      var el = document.getElementById(decodeURIComponent(h));
      if (!el || !isVisibleEl(el)) return;
      var top = targetTopOf(el);
      if (Math.abs(window.scrollY - top) > 3) jumpInstant(top);
      updateActive();
    };
    window.addEventListener('load', function () {
      settleInitialHash();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { settleInitialHash(); });
    });
    updateActive();
    followTocActive(true);
  }

  var yearEls = document.querySelectorAll('[data-year]');
  for (var i = 0; i < yearEls.length; i++) yearEls[i].textContent = String(new Date().getFullYear());
})();
