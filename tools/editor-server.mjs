#!/usr/bin/env node
/**
 * 猫咪日记 · 本地网页可视化编辑器服务（零第三方依赖，Mac / Windows / Linux 通用）
 * - 只监听 127.0.0.1（仅本机可访问）
 * - 预览映射 dist/（与线上一致）；保存写回 content.json 前自动备份到 backups/
 * - 导出 zip 使用纯 Node 压缩，不依赖系统 zip 命令
 */
import http from 'node:http';
import { readFile, writeFile, mkdir, stat, rename, copyFile, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { buildSite } from './build-site.mjs';
import { buildDeployZip } from './package.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');
const EDITOR_DIR = path.join(ROOT, 'editor');
const DATA_FILE = path.join(ROOT, 'content.json');
const MAX_BODY = 25 * 1024 * 1024;
const DEFAULT_PORT = Number(process.env.PORT) || 4317;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
};

const sseClients = new Set();
function broadcastReload() {
  for (const res of sseClients) {
    try { res.write('event: reload\ndata: {}\n\n'); } catch {}
  }
}

function openBrowser(url) {
  if (process.env.OPEN_BROWSER === '0') return;
  try {
    let child;
    if (process.platform === 'win32') {
      child = spawn('cmd.exe', ['/d', '/c', 'start', '""', url], { windowsVerbatimArguments: true, stdio: 'ignore', detached: true });
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { stdio: 'ignore', detached: true });
    } else {
      child = spawn('xdg-open', [url], { stdio: 'ignore', detached: true });
    }
    child.on('error', () => {});
    child.unref();
  } catch {}
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

async function readBody(req, max = MAX_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new Error('提交的内容太大');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function safeJoin(base, rel) {
  const cleanRel = String(rel).replace(/^[/\\]+/, '');
  const full = path.resolve(base, cleanRel);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

/** Windows 下目标文件被占用时 rename 可能报 EPERM/EBUSY，做兼容降级 */
async function writeAtomic(filePath, content) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = filePath + '.' + process.pid + '.tmp';
  await writeFile(tmp, content, 'utf8');
  try {
    await rename(tmp, filePath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EEXIST')) {
      await copyFile(tmp, filePath);
      await rm(tmp, { force: true });
    } else throw err;
  }
}

function stamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function backupContent(oldRaw) {
  try {
    const dir = path.join(ROOT, 'backups');
    await mkdir(dir, { recursive: true });
    let file = path.join(dir, `content-${stamp()}.json`);
    let n = 1;
    while (existsSync(file)) file = path.join(dir, `content-${stamp()}-${++n}.json`);
    await writeFile(file, oldRaw, 'utf8');
    const olds = (await readdir(dir)).filter(f => /^content-.*\.json$/.test(f)).sort();
    while (olds.length > 12) {
      await rm(path.join(dir, olds.shift()), { force: true });
    }
  } catch (e) {
    console.warn('备份旧 content.json 时跳过（不影响本次保存）：', e.message);
  }
}

async function serveFile(res, filePath, downloadName = '') {
  try {
    const st = await stat(filePath);
    if (!st.isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || ext === '.json' ? 'no-store' : 'public, max-age=60'
    };
    if (downloadName) headers['Content-Disposition'] = `attachment; filename="${downloadName}"`;
    res.writeHead(200, headers);
    res.end(await readFile(filePath));
    return true;
  } catch {
    return false;
  }
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/ping') {
    return sendJson(res, 200, { ok: true, app: 'cat-diary-editor', root: ROOT });
  }

  if (req.method === 'GET' && url.pathname === '/api/data') {
    const raw = await readFile(DATA_FILE, 'utf8');
    return sendJson(res, 200, { ok: true, data: JSON.parse(raw) });
  }

  if (req.method === 'GET' && url.pathname === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/save') {
    const rawBuf = await readBody(req);
    let payload;
    try { payload = JSON.parse(rawBuf.toString('utf8')); } catch { return sendJson(res, 400, { ok: false, error: '提交内容不是有效的 JSON 格式' }); }
    const data = payload.data;
    if (!data || typeof data !== 'object' || !data.site || !data.manual || !Array.isArray(data.manual.sections)) {
      return sendJson(res, 400, { ok: false, error: '内容格式不正确，缺少 site / manual / sections' });
    }
    const oldRaw = await readFile(DATA_FILE, 'utf8');
    await backupContent(oldRaw);
    await writeAtomic(DATA_FILE, JSON.stringify(data, null, 2) + '\n');
    try {
      const result = await buildSite(ROOT);
      broadcastReload();
      return sendJson(res, 200, { ok: true, result });
    } catch (err) {
      await writeFile(DATA_FILE, oldRaw, 'utf8');
      try { await buildSite(ROOT); } catch {}
      return sendJson(res, 500, { ok: false, error: '生成网页失败，已恢复原内容：' + err.message });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/upload') {
    const rawName = path.basename(url.searchParams.get('filename') || 'photo.jpg');
    const ext = path.extname(rawName).toLowerCase();
    const allowed = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg']);
    if (!allowed.has(ext)) return sendJson(res, 400, { ok: false, error: '只支持 JPG / PNG / WebP / GIF / SVG 图片' });
    const buf = await readBody(req);
    if (!buf.length) return sendJson(res, 400, { ok: false, error: '图片文件为空' });
    const uploadsDir = path.join(ROOT, 'uploads');
    await mkdir(uploadsDir, { recursive: true });
    const name = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}${ext}`;
    await writeFile(path.join(uploadsDir, name), buf);
    await buildSite(ROOT);
    broadcastReload();
    return sendJson(res, 200, { ok: true, path: `uploads/${name}` });
  }

  if (req.method === 'GET' && url.pathname === '/api/export-zip') {
    const out = path.join(ROOT, 'backups', '.deploy-tmp.zip');
    await buildDeployZip(ROOT, out);
    try {
      const zipBuf = await readFile(out);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="AboutZane-CatDiary-Deploy.zip"',
        'Content-Length': zipBuf.length
      });
      res.end(zipBuf);
    } finally {
      await rm(out, { force: true });
    }
    return;
  }

  return sendJson(res, 404, { ok: false, error: '接口不存在' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

    if (url.pathname === '/' || url.pathname === '/index.html') {
      return await serveFile(res, path.join(EDITOR_DIR, 'index.html'));
    }
    if (url.pathname === '/editor.css' || url.pathname === '/editor.js') {
      return await serveFile(res, path.join(EDITOR_DIR, url.pathname.slice(1)));
    }

    // 网站预览直接映射 dist/（纯成品目录，模拟真实部署环境）
    if (url.pathname === '/site') {
      res.writeHead(302, { Location: '/site/' + (url.search || '') });
      res.end();
      return;
    }
    if (url.pathname.startsWith('/site/')) {
      let rel = url.pathname === '/site/' ? 'index.html' : url.pathname.slice('/site/'.length);
      try { rel = decodeURIComponent(rel); } catch {}
      if (rel.split(/[\\/]/).some(seg => seg.startsWith('.') || seg === '..')) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      const file = safeJoin(DIST_DIR, rel);
      if (!file) { res.writeHead(403).end('Forbidden'); return; }
      if (path.extname(file).toLowerCase() === '.html' && existsSync(file)) {
        let html = await readFile(file, 'utf8');
        const reloadCode = `<script>new EventSource('/api/events').addEventListener('reload',function(){location.reload();});</script>`;
        html = html.includes('</body>') ? html.replace('</body>', reloadCode + '\n</body>') : html + reloadCode;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(html);
        return;
      }
      if (await serveFile(res, file)) return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  } catch (err) {
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    else res.end();
  }
});

async function probeExisting(port) {
  if (process.env.PORT || process.env.NO_SINGLE_INSTANCE === '1') return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 400);
    const r = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: ctrl.signal });
    clearTimeout(timer);
    const j = await r.json();
    return j && j.app === 'cat-diary-editor' && j.root === ROOT;
  } catch { return false; }
}

async function main() {
  if (await probeExisting(DEFAULT_PORT)) {
    const url = `http://127.0.0.1:${DEFAULT_PORT}/`;
    console.log('检测到可视化编辑器已经在运行，直接为你打开浏览器页面（无需重复开窗口）。');
    console.log(`地址：${url}`);
    openBrowser(url);
    process.exit(0);
  }

  function listen(port, tries = 0) {
    server.once('error', (err) => {
      if ((err.code === 'EADDRINUSE' || err.code === 'EACCES') && tries < 20) listen(port + 1, tries + 1);
      else { console.error('启动失败：' + err.message); process.exit(1); }
    });
    server.listen(port, '127.0.0.1', async () => {
      await buildSite(ROOT).catch(e => console.warn('初始构建提醒：', e.message));
      const url = `http://127.0.0.1:${port}/`;
      console.log('');
      console.log('  ================================================');
      console.log('  猫咪日记 · 可视化编辑器已启动');
      console.log(`  地址：${url}`);
      console.log('  在网页里改文字，点「保存并更新网页」即可。');
      console.log('  成品自动写入 dist/，上传网站只用 dist/ 或导出的 zip。');
      console.log('  用完后关闭这个终端窗口（或按 Ctrl+C）即可停止。');
      console.log('  ================================================');
      console.log('');
      openBrowser(url);
    });
  }
  listen(DEFAULT_PORT);
}

main();
