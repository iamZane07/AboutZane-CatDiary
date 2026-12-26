(function () {
  'use strict';

  var state = null;
  var dirty = false;
  var saving = false;
  var currentPanel = 'home';
  var activeSection = 0;

  var BLOCK_LABELS = {
    p: '普通段落', quote: '引用 / 高亮块', h3: '小标题（进目录）', list: '列表',
    kv: '键值信息表', card: '图文卡片（可带照片）', gallery: '纯照片画廊', sign: '右下角落款签名'
  };

  var rootEl = document.getElementById('panel-root');
  var badgeEl = document.getElementById('dirty-badge');
  var toastTimer = null;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg, kind) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'ed-toast show ' + (kind || 'ok');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'ed-toast'; }, 3600);
  }

  function markDirty() {
    dirty = true;
    badgeEl.textContent = '有未保存的修改';
    badgeEl.classList.add('dirty');
  }

  function markClean() {
    dirty = false;
    badgeEl.textContent = '已保存 · 网页已生成';
    badgeEl.classList.remove('dirty');
  }

  function getByPath(obj, path) {
    var keys = String(path).split('.');
    var cur = obj;
    for (var i = 0; i < keys.length; i++) {
      if (cur == null) return undefined;
      cur = cur[keys[i]];
    }
    return cur;
  }

  function setByPath(obj, path, value) {
    var keys = String(path).split('.');
    var cur = obj;
    for (var i = 0; i < keys.length - 1; i++) {
      var k = keys[i];
      if (cur[k] == null) cur[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
      cur = cur[k];
    }
    cur[keys[keys.length - 1]] = value;
  }

  function previewUrl(p) {
    p = String(p || '').trim();
    if (/^(https?:|data:|blob:)/i.test(p)) return p;
    if (!p) return '';
    return '/site/' + p.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '').split('/').map(encodeURIComponent).join('/');
  }

  /* ---------- 表单片段 ---------- */
  function field(o) {
    var id = 'f-' + Math.random().toString(36).slice(2, 8);
    var html = '<div class="ed-field"><label for="' + id + '">' + esc(o.label) + '</label>';
    if (o.type === 'select') {
      html += '<select id="' + id + '" data-path="' + esc(o.path) + '" style="width:100%;padding:10px 12px;border:1px solid #e2d6d8;border-radius:8px;background:#fffdf9;color:inherit;font:inherit">';
      (o.options || []).forEach(function (opt) {
        html += '<option value="' + esc(opt.value) + '"' + (String(o.value) === String(opt.value) ? ' selected' : '') + '>' + esc(opt.label) + '</option>';
      });
      html += '</select>';
    } else if (o.type === 'textarea') {
      html += '<textarea id="' + id + '" rows="' + (o.rows || 3) + '" data-path="' + esc(o.path) + '"' + (o.lines ? ' data-lines="1"' : '') + ' placeholder="' + esc(o.placeholder || '') + '">' + esc(o.value) + '</textarea>';
    } else {
      html += '<input type="' + (o.type || 'text') + '" id="' + id + '" data-path="' + esc(o.path) + '" value="' + esc(o.value) + '" placeholder="' + esc(o.placeholder || '') + '">';
    }
    if (o.hint) html += '<div class="ed-hint">' + esc(o.hint) + '</div>';
    html += '</div>';
    return html;
  }

  function linesField(label, path, arr, hint) {
    return field({ label: label, path: path, type: 'textarea', rows: 4, value: (arr || []).join('\n'), lines: true, hint: hint || '一行写一项，回车换行即可' });
  }

  function check(label, path, value, hint) {
    return '<label class="ed-check"><input type="checkbox" data-path="' + esc(path) + '"' + (value ? ' checked' : '') + '><span>' + esc(label) + (hint ? '<br><small class="ed-hint">' + esc(hint) + '</small>' : '') + '</span></label>';
  }

  function imageField(label, path, value, hint, contain) {
    return '<div class="ed-field"><label>' + esc(label) + '</label>' +
      '<div class="ed-upload-row">' +
        '<div class="ed-thumb-box' + (contain ? ' img-contain' : '') + '">' + (value ? '<img src="' + esc(previewUrl(value)) + '" alt="">' : '<span class="ed-hint">无图</span>') + '</div>' +
        '<div class="ed-upload-controls">' +
          '<input class="ed-input" type="text" data-path="' + esc(path) + '" value="' + esc(value) + '" placeholder="图片路径，如 favicon.jpg">' +
          '<div class="ed-tools"><button type="button" class="ed-mini" data-act="upload" data-target="' + esc(path) + '">从电脑上传图片</button></div>' +
          (hint ? '<div class="ed-hint">' + esc(hint) + '</div>' : '') +
          '<div class="ed-path-text">' + esc(value || '') + '</div>' +
        '</div>' +
      '</div></div>';
  }

  function moveArr(arr, i, delta) {
    var j = i + delta;
    if (j < 0 || j >= arr.length) return;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }

  function footerBar(text) {
    return '<div class="ed-footer-bar"><span>' + esc(text || '改完记得保存，保存时会自动重新生成静态网页（SEO 友好）。') + '</span>' +
      '<div class="ed-tools"><button type="button" class="ed-btn ed-btn-outline" data-act="save-preview">保存并打开预览</button>' +
      '<button type="button" class="ed-btn ed-btn-primary" data-act="save">保存并更新网页</button></div></div>';
  }

  /* ---------- 各面板 ---------- */
  function svgPicker(label, path, cur, hint) {
    var html = '<div class="ed-field"><label>' + esc(label) + '</label><div class="ed-svg-grid">';
    html += '<button type="button" class="ed-svg-card' + (cur === 'random' ? ' active' : '') + '" data-act="pick-svg" data-target="' + esc(path) + '" data-val="random"><svg class="ed-svg-dice" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="4.5"/><circle cx="8.5" cy="8.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.15" fill="currentColor" stroke="none"/></svg><span>随机</span></button>';
    for (var n = 1; n <= 20; n++) {
      var val = 'cat/' + n + '.svg';
      html += '<button type="button" class="ed-svg-card' + (cur === val ? ' active' : '') + '" data-act="pick-svg" data-target="' + esc(path) + '" data-val="' + val + '"><img src="/site/' + val + '" alt="猫咪 ' + n + '" loading="lazy"><span>' + n + ' 号</span></button>';
    }
    html += '</div>' + (hint ? '<div class="ed-hint" style="margin-top:6px">' + esc(hint) + '</div>' : '') + '</div>';
    return html;
  }

  function panelHome() {
    var h = state.site.hero || {};
    var en = state.site.en || {};
    return '<div class="ed-panel-head"><h1>首页文字与照片</h1><p>对应网站打开时的第一屏：日期小票、主标题、自我介绍、标签、右侧拍立得照片。</p></div>' +
      '<div class="ed-card"><h2>大标题与自我介绍</h2><p class="ed-card-sub">普通中文标点随便写，系统会自动转义，不会弄坏网页。</p>' +
        '<div class="ed-grid-2">' + field({ label: '日期小票（如 2026 · 猫咪日记）', path: 'site.hero.dateLabel', value: h.dateLabel }) + field({ label: '网站品牌名（左上角）', path: 'site.brand', value: state.site.brand }) + '</div>' +
        field({ label: '首页主标题', path: 'site.hero.title', value: h.title, type: 'textarea', rows: 2, hint: '按回车换行，建议分两行，效果如「今天也在认真 / 生活与吸猫。」' }) +
        field({ label: '自我介绍正文', path: 'site.hero.bio', value: h.bio, type: 'textarea', rows: 4 }) +
        linesField('粉色小标签', 'site.hero.labels', h.labels, '一行一个标签，建议 2～4 个，例如：INFP、面门教徒、沈嘉辰本人') +
      '</div>' +

      '<details class="ed-card"><summary>左上角品牌小图标（点这里展开选猫或改成随机）</summary><div class="ed-details-body">' +
        svgPicker('左上角图标款式', 'site.brandIcon', state.site.brandIcon || 'cat/1.svg', '支持「随机」：每次刷新随机换一只小图标。深色模式下会自动给图标加奶白贴纸底托，保证清晰。') +
      '</div></details>' +

      '<div class="ed-card"><h2>右侧拍立得照片拼贴</h2>' +
        imageField('主拍立得照片（头像）', 'site.hero.mainPhoto', h.mainPhoto, '建议正方形图片，预览会自动裁成正方形') +
        '<div class="ed-grid-2">' + field({ label: '主照片底下文字', path: 'site.hero.mainCaption', value: h.mainCaption }) + field({ label: '主照片替代文字 alt（无障碍）', path: 'site.hero.mainPhotoAlt', value: h.mainPhotoAlt }) + '</div>' +
        '<div style="border-top:1px dashed var(--line);margin:16px 0"></div>' +
        check('显示左下角的小猫咪拍立得照片', 'site.hero.showSubPhoto', h.showSubPhoto !== false) +
        imageField('猫咪副照片', 'site.hero.subPhoto', h.subPhoto, '建议横向 4:3 照片') +
        field({ label: '小照片底下文字', path: 'site.hero.subCaption', value: h.subCaption }) +
        '<div style="border-top:1px dashed var(--line);margin:16px 0"></div>' +
        check('显示左上角手绘猫咪与粉色小箭头', 'site.hero.showDoodle', h.showDoodle !== false) +
        svgPicker('手绘涂鸦猫咪款式（默认随机）', 'site.hero.doodleCat', h.doodleCat || 'random', '选「随机」时每次刷新网页换一只；点某只猫即可固定用它。深色模式会自动加奶白贴纸底托，保留原配色。') +
      '</div>' +

      '<details class="ed-card"><summary>英文版文案（首页右上角 EN 按钮，点这里展开）</summary><div class="ed-details-body">' +
        check('启用英文切换按钮', 'site.en.enabled', en.enabled) +
        '<div class="ed-grid-2">' +
          field({ label: '英文日期小票', path: 'site.en.heroDate', value: en.heroDate }) +
          field({ label: '左侧标签「首页」英文', path: 'site.en.navHome', value: en.navHome }) +
        '</div>' +
        '<div class="ed-grid-2">' +
          field({ label: '左侧标签「说明书」英文', path: 'site.en.navManual', value: en.navManual }) +
          field({ label: '跳过导航英文（无障碍）', path: 'site.en.skipLink', value: en.skipLink, placeholder: 'Skip to content' }) +
        '</div>' +
        field({ label: '英文主标题', path: 'site.en.heroTitle', value: en.heroTitle, type: 'textarea', rows: 2, hint: '回车换行' }) +
        field({ label: '英文自我介绍', path: 'site.en.heroBio', value: en.heroBio, type: 'textarea', rows: 4 }) +
        linesField('英文标签', 'site.en.heroLabels', en.heroLabels, '一行一个英文标签') +
        '<div class="ed-grid-2">' +
          field({ label: '主照片英文说明', path: 'site.en.mainCaption', value: en.mainCaption }) +
          field({ label: '小照片英文说明', path: 'site.en.subCaption', value: en.subCaption }) +
          field({ label: '导航区英文标题', path: 'site.en.linksHeader', value: en.linksHeader }) +
          field({ label: '导航区英文副标题', path: 'site.en.linksSub', value: en.linksSub }) +
        '</div>' +
        '<h3 style="margin:16px 0 8px;font-size:14px">页脚、赞赏弹窗与按钮英文（留空则跟随中文或默认）</h3>' +
        '<div class="ed-grid-2">' +
          field({ label: '英文页脚小字', path: 'site.en.footerText', value: en.footerText }) +
          field({ label: '英文版权文字（支持 {year}）', path: 'site.en.copyrightText', value: en.copyrightText, placeholder: '留空用中文版权文字' }) +
          field({ label: '英文赞赏弹窗标题', path: 'site.en.tipTitle', value: en.tipTitle }) +
          field({ label: '英文赞赏弹窗说明', path: 'site.en.tipText', value: en.tipText }) +
          field({ label: '语言切换按钮文字（中文态显示）', path: 'site.en.buttonText', value: en.buttonText, placeholder: 'EN' }) +
          field({ label: '切回中文按钮文字（英文态显示）', path: 'site.en.buttonBack', value: en.buttonBack, placeholder: '中' }) +
        '</div>' +
        '<p class="ed-hint">票据卡片的英文在「导航票据卡片」里改；社交按钮的英文在「社交按钮与赞赏」里改，都跟各自条目绑定，调整顺序不会错位。</p>' +
      '</div></details>' + footerBar();
  }

  function s2tipTitle(s) { return s.tipTitle == null ? "心意收到啦！" : s.tipTitle; }
  function s2tipText(s) { return s.tipText == null ? "赞赏码只是放着玩的，看到千万别转～" : s.tipText; }

  function panelSocials() {
    var list = state.site.socials || [];
    var html = '<div class="ed-panel-head"><h1>社交按钮与赞赏</h1><p>显示在首页自我介绍下方的一排下划线链接。勾选「赞赏弹窗」后，点击会弹出二维码而不是跳走。</p></div>' +
      '<div class="ed-card"><h2>链接列表</h2><p class="ed-card-sub">邮箱请写成 mailto:hello@example.com；外部网址会自动在新标签页打开。</p>';
    list.forEach(function (s, i) {
      html += '<div class="ed-item-card">' +
        '<div class="ed-item-head"><div class="ed-item-title"><span class="ed-num">' + (i + 1) + '</span><span>' + esc(s.label || '未命名') + '</span></div>' +
        '<div class="ed-tools">' +
          '<button type="button" class="ed-mini" data-act="up-social" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑ 上移</button>' +
          '<button type="button" class="ed-mini" data-act="down-social" data-i="' + i + '"' + (i === list.length - 1 ? ' disabled' : '') + '>↓ 下移</button>' +
          '<button type="button" class="ed-mini danger" data-act="del-social" data-i="' + i + '">删除</button>' +
        '</div></div>' +
        '<div class="ed-grid-2">' +
          field({ label: '按钮文字（中文）', path: 'site.socials.' + i + '.label', value: s.label }) +
          field({ label: '按钮英文文字（切到 EN 时显示，可留空）', path: 'site.socials.' + i + '.enLabel', value: s.enLabel }) +
        '</div>' +
        field({ label: '跳转地址（或图片路径）', path: 'site.socials.' + i + '.href', value: s.href, hint: '勾选赞赏弹窗后这里放二维码图片路径，默认 thankyou.jpg；邮箱写 mailto:hello@example.com' }) +
        check('这是一个「赞赏」按钮（点击弹出二维码弹窗）', 'site.socials.' + i + '.tip', !!s.tip) +
      '</div>';
    });
    html += '<button type="button" class="ed-btn ed-btn-outline" data-act="add-social">＋ 添加社交链接</button></div>' +
      '<div class="ed-card"><h2>赞赏弹窗设置</h2>' +
        '<div class="ed-grid-2">' +
          field({ label: '弹窗标题', path: 'site.tipTitle', value: s2tipTitle(state.site), placeholder: '心意收到啦！' }) +
          field({ label: '弹窗说明文字', path: 'site.tipText', value: s2tipText(state.site), placeholder: '赞赏码只是放着玩的，看到千万别转～' }) +
        '</div>' +
        imageField('二维码图片', 'site.tipImage', state.site.tipImage || 'thankyou.jpg', '弹窗里展示的收款码图片；本地上传后记得点保存') +
      '</div>' + footerBar();
    return html;
  }

  function panelLinks() {
    var s = state.site;
    var links = s.links || [];
    var html = '<div class="ed-panel-head"><h1>导航票据卡片</h1><p>首页下半部分的 4 张（可任意增减）车票式入口。左侧编号自动生成，卡片右侧会自动判断显示「→」还是外链「↗」。</p></div>' +
      '<div class="ed-card"><h2>导航区标题</h2><div class="ed-grid-2">' +
        field({ label: '区块标题', path: 'site.linksHeader', value: s.linksHeader }) +
        field({ label: '区块副标题（小灰字）', path: 'site.linksSub', value: s.linksSub }) +
      '</div></div>';
    links.forEach(function (item, i) {
      html += '<div class="ed-card">' +
        '<div class="ed-item-head"><div class="ed-item-title"><span class="ed-num">' + String(i + 1).padStart(2, '0') + '</span><span>' + esc(item.title || '未命名票据') + '</span>' + (item.highlight ? '<span class="ed-block-tag">粉色高亮</span>' : '') + (item.disabled ? '<span class="ed-block-tag">暂不可点</span>' : '') + '</div>' +
          '<div class="ed-tools">' +
            '<button type="button" class="ed-mini" data-act="up-link" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑ 上移</button>' +
            '<button type="button" class="ed-mini" data-act="down-link" data-i="' + i + '"' + (i === links.length - 1 ? ' disabled' : '') + '>↓ 下移</button>' +
            '<button type="button" class="ed-mini danger" data-act="del-link" data-i="' + i + '">删除这张卡</button>' +
          '</div></div>' +
        '<div class="ed-grid-2">' +
          field({ label: '卡片名称', path: 'site.links.' + i + '.title', value: item.title }) +
          field({ label: '一句话简介', path: 'site.links.' + i + '.desc', value: item.desc }) +
        '</div>' +
        field({ label: '点击跳转地址', path: 'site.links.' + i + '.href', value: item.href, hint: '站内页面写 manual.html；站外博客写完整 https://... 地址' }) +
        '<div class="ed-grid-2">' +
          check('粉色高亮票根（浅色底强调，适合常用入口）', 'site.links.' + i + '.highlight', !!item.highlight) +
          check('单独一栏通栏展示（不占三列网格，适合做个人说明书核心入口）', 'site.links.' + i + '.separate', !!item.separate) +
        '</div>' +
        check('标记为「筹备中」，卡片不可点击', 'site.links.' + i + '.disabled', !!item.disabled) +
        field({ label: '不可点击时右上角显示的角标文字', path: 'site.links.' + i + '.badge', value: item.badge || '', placeholder: '如：咕咕中 / 筹备中' }) +
        '<details class="ed-sub"><summary>英文名称和简介（点展开）</summary><div class="ed-grid-2">' +
          field({ label: '英文卡片名称', path: 'site.links.' + i + '.enTitle', value: item.enTitle || '' }) +
          field({ label: '英文一句话简介', path: 'site.links.' + i + '.enDesc', value: item.enDesc || '' }) +
        '</div></details>' +
      '</div>';
    });
    html += '<button type="button" class="ed-btn ed-btn-outline" data-act="add-link">＋ 添加导航卡片</button>' + footerBar('提示：删除或调整卡片顺序不会影响英文翻译，英文是跟每张卡片绑定的。');
    return html;
  }

  function defaultBlock(type) {
    if (type === 'p') return { type: 'p', text: '' };
    if (type === 'quote') return { type: 'quote', text: '' };
    if (type === 'h3') return { type: 'h3', text: '新小标题' };
    if (type === 'list') return { type: 'list', ordered: false, items: ['第一条', '第二条'] };
    if (type === 'kv') return { type: 'kv', items: [['项目', '内容']] };
    if (type === 'card') return { type: 'card', emoji: '', title: '新的图文卡片', text: '在这里写卡片正文。', photos: [] };
    if (type === 'gallery') return { type: 'gallery', photos: [] };
    return { type: 'sign', text: '—— 沈嘉辰' };
  }

  function photosEditor(basePath, photos, bIdx) {
    photos = photos || [];
    var html = '<div class="ed-field"><label>照片列表（可选，已添加 ' + photos.length + ' 张）</label>';
    photos.forEach(function (p, j) {
      var bp = basePath + '.' + j;
      html += '<div class="ed-photo-row">' +
        '<div class="ed-thumb-box">' + (p.src ? '<img src="' + esc(previewUrl(p.src)) + '" alt="">' : '') + '</div>' +
        '<div class="ed-photo-fields">' +
          '<div class="ed-row-inline">' +
            '<input class="ed-input" type="text" data-path="' + bp + '.src" value="' + esc(p.src || '') + '" placeholder="图片路径，如 pic/cat-1.png">' +
            '<button type="button" class="ed-mini" style="flex:0 0 auto" data-act="upload" data-target="' + bp + '.src">上传图片</button>' +
          '</div>' +
          '<div class="ed-row-inline">' +
            '<input class="ed-input" type="text" data-path="' + bp + '.title" value="' + esc(p.title || '') + '" placeholder="照片标题（如 窗边的猫）">' +
            '<input class="ed-input" type="text" data-path="' + bp + '.desc" value="' + esc(p.desc || '') + '" placeholder="照片说明（如 英短 · 2024 年生）">' +
          '</div>' +
        '</div>' +
        '<div class="ed-tools">' +
          '<button type="button" class="ed-mini" data-act="up-photo" data-b="' + bIdx + '" data-p="' + j + '" title="上移">↑</button>' +
          '<button type="button" class="ed-mini" data-act="down-photo" data-b="' + bIdx + '" data-p="' + j + '" title="下移">↓</button>' +
          '<button type="button" class="ed-mini danger" data-act="del-photo" data-b="' + bIdx + '" data-p="' + j + '">删图</button>' +
        '</div>' +
      '</div>';
    });
    html += '<button type="button" class="ed-mini" style="align-self:flex-start" data-act="add-photo" data-b="' + bIdx + '">＋ 给这里加一张照片</button></div>';
    return html;
  }

  function blockFields(b, base, bIdx) {
    if (b.type === 'p') return field({ label: '段落正文', path: base + '.text', value: b.text, type: 'textarea', rows: 4, hint: '普通回车会换行，空一行会分成新段落。支持 **加粗**、~~删除线~~、[链接文字](https://...)' });
    if (b.type === 'quote') return field({ label: '引用文字（粉色左边线卡片）', path: base + '.text', value: b.text, type: 'textarea', rows: 3 });
    if (b.type === 'h3') return field({ label: '小标题文字', path: base + '.text', value: b.text, hint: '会自动收录进页面目录，方便读者点击跳转' });
    if (b.type === 'list') return check('使用 1、2、3 有序编号（不勾就是圆点列表）', base + '.ordered', !!b.ordered) + linesField('列表条目', base + '.items', b.items, '一行写一条');
    if (b.type === 'kv') {
      var items = b.items || [];
      var kvHtml = '<div class="ed-field"><label>键值信息行（左：标签，右：内容）</label>';
      items.forEach(function (row, r) {
        kvHtml += '<div class="ed-kv-row">' +
          '<input class="ed-input" type="text" data-path="' + base + '.items.' + r + '.0" value="' + esc(Array.isArray(row) ? row[0] : '') + '" placeholder="如：MBTI">' +
          '<input class="ed-input" type="text" data-path="' + base + '.items.' + r + '.1" value="' + esc(Array.isArray(row) ? row[1] : '') + '" placeholder="如：INFP">' +
          '<button type="button" class="ed-mini danger" data-act="del-kv" data-b="' + bIdx + '" data-r="' + r + '">删除行</button>' +
        '</div>';
      });
      kvHtml += '<button type="button" class="ed-mini" style="align-self:flex-start" data-act="add-kv" data-b="' + bIdx + '">＋ 添加一行</button></div>';
      return kvHtml;
    }
    if (b.type === 'card') {
      return '<div class="ed-grid-2">' +
        field({ label: '小图标 / emoji（可留空，不填更干净）', path: base + '.emoji', value: b.emoji || '', placeholder: '例如 🎨 或直接留空' }) +
        field({ label: '卡片标题（进目录）', path: base + '.title', value: b.title }) +
      '</div>' +
      field({ label: '卡片正文', path: base + '.text', value: b.text, type: 'textarea', rows: 5, hint: '空一行分段；段落之间用空行隔开，支持 **加粗** 和 [链接](url)' }) +
      photosEditor(base + '.photos', b.photos, bIdx);
    }
    if (b.type === 'gallery') return photosEditor(base + '.photos', b.photos, bIdx);
    return field({ label: '落款文字（右对齐粉色字）', path: base + '.text', value: b.text });
  }

  function panelManual() {
    var m = state.manual;
    var secs = m.sections || [];
    if (activeSection >= secs.length) activeSection = Math.max(0, secs.length - 1);
    var tabs = secs.map(function (sec, i) {
      var mainTitle = String(sec.title || '').split(/[｜|]/)[0];
      return '<button type="button" class="ed-sec-tab' + (i === activeSection ? ' active' : '') + '" data-act="select-section" data-i="' + i + '">' + String(i).padStart(2, '0') + ' · ' + esc(mainTitle) + '</button>';
    }).join('') + '<button type="button" class="ed-sec-tab" data-act="add-section">＋ 新章节</button>';

    var secHtml = '';
    var sec = secs[activeSection];
    if (sec) {
      var opts = '';
      Object.keys(BLOCK_LABELS).forEach(function (k) { opts += '<option value="' + k + '">' + BLOCK_LABELS[k] + '</option>'; });
      var blocksHtml = (sec.blocks || []).map(function (b, bIdx) {
        var base = 'manual.sections.' + activeSection + '.blocks.' + bIdx;
        return '<div class="ed-item-card">' +
          '<div class="ed-item-head"><div class="ed-item-title"><span class="ed-num">' + (bIdx + 1) + '</span><span class="ed-block-tag">' + BLOCK_LABELS[b.type] + '</span></div>' +
          '<div class="ed-tools">' +
            '<button type="button" class="ed-mini" data-act="up-block" data-b="' + bIdx + '"' + (bIdx === 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="ed-mini" data-act="down-block" data-b="' + bIdx + '"' + (bIdx === sec.blocks.length - 1 ? ' disabled' : '') + '>↓</button>' +
            '<button type="button" class="ed-mini danger" data-act="del-block" data-b="' + bIdx + '">删除</button>' +
          '</div></div>' + blockFields(b, base, bIdx) +
        '</div>';
      }).join('');

      secHtml = '<div class="ed-card">' +
        '<div class="ed-sec-toolbar">' +
          '<div style="flex:1;min-width:260px"><label class="ed-hint" style="display:block;margin-bottom:4px">当前章节标题（编号会自动生成；可在标题里写「｜副标题」）</label>' +
          '<input class="ed-input ed-sec-title-input" type="text" data-path="manual.sections.' + activeSection + '.title" value="' + esc(sec.title) + '"></div>' +
          '<div class="ed-tools">' +
            '<button type="button" class="ed-mini" data-act="move-section-up">↑ 章节前移</button>' +
            '<button type="button" class="ed-mini" data-act="move-section-down">↓ 章节后移</button>' +
            '<button type="button" class="ed-mini danger" data-act="del-section">删除整个章节</button>' +
          '</div>' +
        '</div>' +
        '<div class="ed-add-bar"><span style="font-weight:600;font-size:13px">在末尾添加内容：</span><select id="add-block-type">' + opts + '</select><button type="button" class="ed-btn ed-btn-primary" style="padding:7px 13px" data-act="add-block">＋ 添加</button></div>' +
        (blocksHtml || '<p class="ed-hint" style="padding:20px;text-align:center">这一章还没有内容块，点上面「＋ 添加」写第一段吧。</p>') +
        '<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">' + optsBar('把内容块加到哪里？直接选上面的章节标签切换即可。') + '</div>' +
      '</div>';
    }

    return '<div class="ed-panel-head"><h1>个人说明书（内容编辑器）</h1><p>点击章节标签切换章节，每个内容块都可以上下移动、删除或单独添加。目录、编号、锚点全部自动生成。</p></div>' +
      '<div class="ed-card"><h2>说明书头部信息</h2>' +
        '<div class="ed-grid-2">' + field({ label: '顶部小标签', path: 'manual.tag', value: m.tag }) + field({ label: '说明书大标题', path: 'manual.title', value: m.title }) + '</div>' +
        field({ label: '一句话副标题', path: 'manual.subtitle', value: m.subtitle }) +
        field({ label: '最后更新日期', path: 'manual.updated', value: m.updated, placeholder: '如 2026年12月26日', hint: '保存时会自动更新网页的 sitemap 日期；这里的展示文字可以顺手改成当天' }) +
      '</div>' +
      '<details class="ed-card"><summary>说明书界面小字（目录标题、返回链接、回到顶部、日期前缀）</summary><div class="ed-details-body"><div class="ed-grid-2">' +
        field({ label: '日期前缀', path: 'manual.updatedPrefix', value: m.updatedPrefix == null ? '最后更新：' : m.updatedPrefix }) +
        field({ label: '电脑端目录标题', path: 'manual.tocTitle', value: m.tocTitle, placeholder: '本页目录' }) +
        field({ label: '手机端目录折叠条文字', path: 'manual.tocMobileSummary', value: m.tocMobileSummary, placeholder: '本页目录 · 点击展开' }) +
        field({ label: '目录底部返回链接文字', path: 'manual.backHomeText', value: m.backHomeText, placeholder: '← 返回首页' }) +
        field({ label: '正文末尾返回链接文字', path: 'manual.endBackText', value: m.endBackText, placeholder: '← 返回首页看看其他角落' }) +
        field({ label: '回到顶部按钮文字', path: 'manual.backTopText', value: m.backTopText, placeholder: '回到顶部 ↑' }) +
      '</div><p class="ed-hint">提示：留空目录标题会显示默认「本页目录」；返回/顶部按钮文字填空格以外的自定义字即可完全替换。</p></div></details>' +
      '<div class="ed-sec-tabs">' + tabs + '</div>' + secHtml + footerBar('建议：大改说明书时点「保存并打开预览」，右侧预览标签页会在以后每次保存时自动刷新。');
  }

  function optsBar(t) { return '<span class="ed-hint">' + esc(t) + '</span>'; }

  function panelSettings() {
    var s = state.site;
    var ui = s.ui || {};
    var fl = Array.isArray(s.footerLinks) ? s.footerLinks : [];
    var flHtml = fl.map(function (f, i) {
      return '<div class="ed-item-card">' +
        '<div class="ed-item-head"><div class="ed-item-title"><span class="ed-num">' + (i + 1) + '</span><span>' + esc(f.text || '链接') + '</span></div>' +
        '<div class="ed-tools">' +
          '<button type="button" class="ed-mini" data-act="up-fl" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑ 上移</button>' +
          '<button type="button" class="ed-mini" data-act="down-fl" data-i="' + i + '"' + (i === fl.length - 1 ? ' disabled' : '') + '>↓ 下移</button>' +
          '<button type="button" class="ed-mini danger" data-act="del-fl" data-i="' + i + '">删除</button>' +
        '</div></div>' +
        '<div class="ed-grid-2">' +
          field({ label: '链接文字', path: 'site.footerLinks.' + i + '.text', value: f.text }) +
          field({ label: '英文文字（切到 EN 显示）', path: 'site.footerLinks.' + i + '.enText', value: f.enText }) +
        '</div>' +
        field({ label: '跳转地址', path: 'site.footerLinks.' + i + '.href', value: f.href, hint: '站内写 manual.html，邮箱写 mailto:xxx@xx.com，站外写 https://...' }) +
      '</div>';
    }).join('');

    return '<div class="ed-panel-head"><h1>网站、页脚与 SEO 设置</h1><p>页脚 Copyright、备案号、界面小字、搜索引擎标题和自定义外观全在这里改。</p></div>' +

      '<div class="ed-card"><h2>域名与作者身份</h2>' +
        field({ label: '网站正式域名', path: 'site.url', value: s.url, placeholder: 'https://example.com', hint: '结尾不要加斜杠，部署到哪个域名就填哪个' }) +
        '<div class="ed-grid-2">' + field({ label: '左上角品牌名', path: 'site.brand', value: s.brand }) + field({ label: '右上角日记编号', path: 'site.diaryNo', value: s.diaryNo }) + '</div>' +
        field({ label: '作者姓名（SEO 作者与搜索引擎结构化数据用）', path: 'site.ownerName', value: s.ownerName, placeholder: '沈嘉辰' }) +
      '</div>' +

      '<div class="ed-card"><h2>页脚 Copyright、备案号与小字</h2>' +
        field({ label: '版权文字（Copyright）', path: 'site.copyrightText', value: s.copyrightText, placeholder: '沈嘉辰的猫咪日记', hint: '留空则不显示版权部分；支持 {year} 自动替换当前年份（写了 {year} 就不会自动加 © 和年份前缀）。' }) +
        field({ label: '版权旁的一句话小字', path: 'site.footerText', value: s.footerText, placeholder: '由沈嘉辰和两只猫共同运营' }) +
        '<div class="ed-grid-2">' +
          field({ label: 'ICP 备案号（可选，留空不显示）', path: 'site.icpText', value: s.icpText, placeholder: '如 赣ICP备2026xxxxxx号-1' }) +
          field({ label: '备案号点击跳转链接', path: 'site.icpUrl', value: s.icpUrl, placeholder: 'https://beian.miit.gov.cn/' }) +
        '</div>' +
      '</div>' +

      '<div class="ed-card"><h2>页脚右侧链接（说明书 / Email / 备案旁）</h2><p class="ed-card-sub">可以增删、排序；外部网址自动新标签页打开。</p>' +
        flHtml +
        '<button type="button" class="ed-btn ed-btn-outline" data-act="add-fl">＋ 添加页脚链接</button>' +
      '</div>' +

      '<div class="ed-card"><h2>界面标签与小字</h2><div class="ed-grid-2">' +
        field({ label: '左侧边缘标签 1（默认：首页）', path: 'site.ui.tabHome', value: ui.tabHome }) +
        field({ label: '左侧边缘标签 2（默认：说明书）', path: 'site.ui.tabManual', value: ui.tabManual }) +
      '</div>' +
        field({ label: '无障碍跳过导航文字（默认：跳到正文）', path: 'site.ui.skipLink', value: ui.skipLink }) +
      '</div>' +

      '<div class="ed-card"><h2>搜索引擎 SEO 与分享图</h2>' +
        field({ label: '首页 SEO 标题（浏览器标签 & 搜索结果标题）', path: 'site.homeTitle', value: s.homeTitle, hint: '建议 20～35 个汉字' }) +
        field({ label: '首页 SEO 描述', path: 'site.homeDescription', value: s.homeDescription, type: 'textarea', rows: 3, hint: '建议 60～120 个汉字，概括你是谁、网站有什么' }) +
        field({ label: '说明书页 SEO 标题', path: 'site.manualSeoTitle', value: s.manualSeoTitle }) +
        field({ label: '说明书页 SEO 描述', path: 'site.manualSeoDescription', value: s.manualSeoDescription, type: 'textarea', rows: 3 }) +
        '<div class="ed-grid-2">' +
          field({ label: '浏览器小图标 favicon 路径', path: 'site.favicon', value: s.favicon, placeholder: 'favicon.ico' }) +
          field({ label: '社交分享缩略图路径（og:image）', path: 'site.ogImage', value: s.ogImage, placeholder: '留空默认用首页主照片' }) +
        '</div>' +
        field({ label: 'meta 关键词 keywords（可选，逗号分隔）', path: 'site.keywords', value: s.keywords, placeholder: 'INFP, 个人说明书, 猫咪日记' }) +
      '</div>' +

      '<div class="ed-card"><h2>深浅色主题</h2>' +
        field({ label: '默认主题模式（深浅色自适应）', path: 'site.defaultTheme', value: s.defaultTheme || 'auto', type: 'select', options: [
          { value: 'auto', label: '跟随系统（推荐：系统深色就用深色，系统浅色就用浅色）' },
          { value: 'light', label: '固定浅色纸面' },
          { value: 'dark', label: '固定深色手帐' }
        ], hint: '访客手动点右上角月亮/太阳按钮后，浏览器会记住访客的选择（双击按钮可恢复跟随系统）。浏览器顶栏深浅色沿用下面外观面板里的颜色设置。' }) +
      '</div>' +
      '<details class="ed-card"><summary>外观微调与自定义 CSS（点这里展开，不懂可留空）</summary><div class="ed-details-body">' +
        '<div class="ed-grid-2">' +
          field({ label: '浅色模式浏览器顶栏颜色', path: 'site.themeLightColor', value: s.themeLightColor, placeholder: '#efe9de' }) +
          field({ label: '深色模式浏览器顶栏颜色', path: 'site.themeDarkColor', value: s.themeDarkColor, placeholder: '#211b19' }) +
        '</div>' +
        field({ label: '自定义 CSS（追加在原样式之后生效）', path: 'site.customCss', value: s.customCss, type: 'textarea', rows: 8, placeholder: '/* 例如：想把强调粉换成雾蓝，取消下面注释即可\n:root { --rose: #6d8ec9; --rose-deep: #5275b5; }\n*/', hint: '保存为独立 custom.css 文件。改乱了把框里内容清空再保存就能恢复原样。' }) +
      '</div></details>' +

      '<div class="ed-card"><h2>搜索引擎认识的「其他名字」与社交关系（自动）</h2>' +
        linesField('其他名字 / 曾用名 / 英文名列表（alternateName）', 'site.ownerAltNames', s.ownerAltNames, '一行一个，例如：Zane') +
        '<p class="ed-hint">结构化数据里的 email 和 sameAs（GitHub 等主页链接）会自动从「社交按钮与赞赏」列表里提取，改社交链接后这里同步更新。</p>' +
      '</div>' + footerBar('部署提醒：上传网站只用 dist/ 文件夹或导出的 zip / 上传文件夹，不含编辑器和数据。');
  }

  /* ---------- 渲染 ---------- */
  function renderPanel() {
    if (!state) return;
    document.querySelectorAll('.ed-nav button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-panel') === currentPanel);
    });
    if (currentPanel === 'home') rootEl.innerHTML = panelHome();
    else if (currentPanel === 'socials') rootEl.innerHTML = panelSocials();
    else if (currentPanel === 'links') rootEl.innerHTML = panelLinks();
    else if (currentPanel === 'manual') rootEl.innerHTML = panelManual();
    else rootEl.innerHTML = panelSettings();
  }

  function onFieldChange(e) {
    var el = e.target;
    if (!el || !el.hasAttribute || !el.hasAttribute('data-path')) return;
    var path = el.getAttribute('data-path');
    var val;
    if (el.type === 'checkbox') val = el.checked;
    else if (el.hasAttribute('data-lines')) val = el.value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    else val = el.value;
    setByPath(state, path, val);
    markDirty();
  }
  document.addEventListener('input', onFieldChange);
  document.addEventListener('change', function (e) {
    onFieldChange(e);
  });

  /* ---------- 上传图片 ---------- */
  function uploadToPath(targetPath) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/gif,image/svg+xml';
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      toast('正在上传图片…', '');
      fetch('/api/upload?filename=' + encodeURIComponent(file.name), { method: 'POST', body: file })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.error || '上传失败');
          setByPath(state, targetPath, res.path);
          markDirty();
          renderPanel();
          toast('图片已放入 uploads/，保存后就会出现在网页里。');
        })
        .catch(function (err) { toast('上传失败：' + err.message, 'err'); });
    });
    input.click();
  }

  /* ---------- 保存 / 导出 ---------- */
  function saveData(openPreview) {
    if (saving) return Promise.resolve(false);
    saving = true;
    var buttons = document.querySelectorAll('#btn-save, [data-act="save"]');
    buttons.forEach(function (b) { b.disabled = true; b.textContent = '正在保存生成…'; });
    return fetch('/api/save', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: state })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) throw new Error(res.error || '保存失败');
      markClean();
      toast('已保存！index.html 和 manual.html 已重新生成，预览页已自动刷新。');
      if (openPreview) window.open('/site/', 'catDiaryPreview');
      return true;
    }).catch(function (err) {
      toast('保存失败：' + err.message, 'err');
      return false;
    }).finally(function () {
      saving = false;
      document.querySelectorAll('#btn-save').forEach(function (b) { b.disabled = false; b.textContent = '保存并更新网页'; });
      renderPanel();
    });
  }

  /* ---------- 按钮动作委托 ---------- */
  document.addEventListener('click', function (e) {
    var navBtn = e.target.closest('.ed-nav button');
    if (navBtn) {
      currentPanel = navBtn.getAttribute('data-panel');
      renderPanel();
      return;
    }
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    var i = Number(btn.getAttribute('data-i'));

    if (act === 'save') saveData(false);
    else if (act === 'pick-svg') {
      setByPath(state, btn.getAttribute('data-target'), btn.getAttribute('data-val'));
      markDirty();
      var grid = btn.closest('.ed-svg-grid');
      if (grid) grid.querySelectorAll('.ed-svg-card').forEach(function (c) { c.classList.toggle('active', c === btn); });
    }
    else if (act === 'save-preview') saveData(true);
    else if (act === 'upload') uploadToPath(btn.getAttribute('data-target'));
    else if (act === 'add-social') { state.site.socials.push({ label: '新链接', href: 'https://', tip: false }); markDirty(); renderPanel(); }
    else if (act === 'del-social') { if (confirm('确定删除这个社交按钮吗？')) { state.site.socials.splice(i, 1); markDirty(); renderPanel(); } }
    else if (act === 'up-social') { moveArr(state.site.socials, i, -1); markDirty(); renderPanel(); }
    else if (act === 'down-social') { moveArr(state.site.socials, i, 1); markDirty(); renderPanel(); }
    else if (act === 'add-link') { state.site.links.push({ title: '新入口', desc: '一句话介绍', href: 'https://', badge: '', disabled: false, highlight: false, separate: false, enTitle: '', enDesc: '' }); markDirty(); renderPanel(); }
    else if (act === 'del-link') { if (confirm('确定删除这张导航卡片吗？')) { state.site.links.splice(i, 1); markDirty(); renderPanel(); } }
    else if (act === 'up-link') { moveArr(state.site.links, i, -1); markDirty(); renderPanel(); }
    else if (act === 'add-fl') { if (!Array.isArray(state.site.footerLinks)) state.site.footerLinks = []; state.site.footerLinks.push({ text: '新链接', href: 'https://', enText: '' }); markDirty(); renderPanel(); }
    else if (act === 'del-fl') { if (confirm('确定删除这个页脚链接吗？')) { state.site.footerLinks.splice(i, 1); markDirty(); renderPanel(); } }
    else if (act === 'up-fl') { moveArr(state.site.footerLinks, i, -1); markDirty(); renderPanel(); }
    else if (act === 'down-fl') { moveArr(state.site.footerLinks, i, 1); markDirty(); renderPanel(); }
    else if (act === 'down-link') { moveArr(state.site.links, i, 1); markDirty(); renderPanel(); }
    else if (act === 'select-section') { activeSection = i; renderPanel(); }
    else if (act === 'add-section') {
      state.manual.sections.push({ title: '新章节', blocks: [{ type: 'p', text: '' }] });
      activeSection = state.manual.sections.length - 1;
      markDirty(); renderPanel();
    }
    else if (act === 'move-section-up' || act === 'move-section-down') {
      var d = act === 'move-section-up' ? -1 : 1;
      var j = activeSection + d;
      if (j >= 0 && j < state.manual.sections.length) { moveArr(state.manual.sections, activeSection, d); activeSection = j; markDirty(); renderPanel(); }
    }
    else if (act === 'del-section') {
      if (state.manual.sections.length <= 1) { toast('至少要保留一个章节哦', 'err'); return; }
      if (confirm('确定删除「' + (state.manual.sections[activeSection].title || '') + '」整章内容吗？')) {
        state.manual.sections.splice(activeSection, 1);
        activeSection = Math.max(0, activeSection - 1);
        markDirty(); renderPanel();
      }
    }
    else if (act === 'add-block') {
      var sel = document.getElementById('add-block-type');
      state.manual.sections[activeSection].blocks.push(defaultBlock(sel ? sel.value : 'p'));
      markDirty(); renderPanel();
    }
    else if (act === 'up-block' || act === 'down-block') {
      var blocks = state.manual.sections[activeSection].blocks;
      moveArr(blocks, Number(btn.getAttribute('data-b')), act === 'up-block' ? -1 : 1);
      markDirty(); renderPanel();
    }
    else if (act === 'del-block') {
      if (confirm('确定删除这个内容块吗？')) {
        state.manual.sections[activeSection].blocks.splice(Number(btn.getAttribute('data-b')), 1);
        markDirty(); renderPanel();
      }
    }
    else if (act === 'add-kv') {
      var bIdx = Number(btn.getAttribute('data-b'));
      var b = state.manual.sections[activeSection].blocks[bIdx];
      if (!b.items) b.items = [];
      b.items.push(['新标签', '内容']);
      markDirty(); renderPanel();
    }
    else if (act === 'del-kv') {
      var b2 = state.manual.sections[activeSection].blocks[Number(btn.getAttribute('data-b'))];
      b2.items.splice(Number(btn.getAttribute('data-r')), 1);
      markDirty(); renderPanel();
    }
    else if (act === 'add-photo') {
      var b3 = state.manual.sections[activeSection].blocks[Number(btn.getAttribute('data-b'))];
      if (!b3.photos) b3.photos = [];
      b3.photos.push({ src: 'pic/cat-1.png', title: '照片标题', desc: '照片说明' });
      markDirty(); renderPanel();
    }
    else if (act === 'up-photo' || act === 'down-photo' || act === 'del-photo') {
      var b4 = state.manual.sections[activeSection].blocks[Number(btn.getAttribute('data-b'))];
      var pIdx = Number(btn.getAttribute('data-p'));
      if (act === 'up-photo') moveArr(b4.photos, pIdx, -1);
      else if (act === 'down-photo') moveArr(b4.photos, pIdx, 1);
      else b4.photos.splice(pIdx, 1);
      markDirty(); renderPanel();
    }
  });

  /* ---------- 顶栏按钮 ---------- */
  document.getElementById('btn-save').addEventListener('click', function () { saveData(false); });
  document.getElementById('btn-preview').addEventListener('click', function () {
    window.open('/site/', 'catDiaryPreview');
  });
  document.getElementById('btn-backup').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'content-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('备份文件已开始下载。');
  });
  document.getElementById('btn-import').addEventListener('click', function () {
    document.getElementById('file-import').click();
  });
  document.getElementById('file-import').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (!parsed.site || !parsed.manual || !Array.isArray(parsed.manual.sections)) throw new Error('不是有效的网站备份文件');
        state = parsed;
        activeSection = 0;
        markDirty();
        renderPanel();
        toast('备份已导入到编辑器，确认无误后点「保存并更新网页」才会生效。');
      } catch (err) { toast('导入失败：' + err.message, 'err'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
  document.getElementById('btn-export-zip').addEventListener('click', function () {
    var go = function () {
      toast('正在打包部署文件…', '');
      window.location.href = '/api/export-zip';
    };
    if (dirty) saveData(false).then(function (ok) { if (ok) setTimeout(go, 300); });
    else go();
  });

  window.addEventListener('beforeunload', function (e) {
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  fetch('/api/data').then(function (r) { return r.json(); }).then(function (res) {
    if (!res.ok) throw new Error(res.error || '读取失败');
    state = res.data;
    renderPanel();
  }).catch(function (err) {
    rootEl.innerHTML = '<div class="ed-card"><h2>读取内容失败</h2><p>' + esc(err.message) + '</p></div>';
  });
})();
