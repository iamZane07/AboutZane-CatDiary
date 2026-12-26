#!/usr/bin/env node
/**
 * 导出网站部署文件（纯 Node，跨 Mac / Windows / Linux）
 * 支持只导 zip、只导上传目录文件夹、或两个都要：
 *   node tools/package.mjs --mode zip                 只导出 AboutZane-CatDiary-Deploy.zip
 *   node tools/package.mjs --mode dir                 只导出 AboutZane-CatDiary-Upload/ 文件夹
 *   node tools/package.mjs --mode both                两个都导出
 *   node tools/package.mjs --mode both --dest 目录    指定导出到哪（默认项目上一级目录）
 * 不带 --mode 时默认 zip。
 */
import { readFile, writeFile, readdir, stat, cp, rm, mkdir } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './build-site.mjs';
import { createZipBuffer, isJunkName } from './zip-util.mjs';

export const ZIP_NAME = 'AboutZane-CatDiary-Deploy.zip';
export const DIR_NAME = 'AboutZane-CatDiary-Upload';

async function walkFilesNoJunk(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    if (isJunkName(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walkFilesNoJunk(full)));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

/** 把 dist/ 导出为一个干净的纯网页文件夹（每次重建同名导出目录，不残留旧文件） */
export async function exportUploadDir(rootDir, destDir) {
  const distDir = path.join(rootDir, 'dist');
  const outDir = path.join(destDir, DIR_NAME);
  if (path.resolve(outDir) === path.resolve(rootDir) || path.resolve(outDir) === path.dirname(path.resolve(rootDir))) {
    throw new Error('导出目录位置不安全，已取消');
  }
  const tmpOut = outDir + '.tmp-' + process.pid;
  await rm(tmpOut, { recursive: true, force: true });
  await mkdir(tmpOut, { recursive: true });
  await cp(distDir, tmpOut, { recursive: true });
  await rm(outDir, { recursive: true, force: true });
  await cp(tmpOut, outDir, { recursive: true });
  await rm(tmpOut, { recursive: true, force: true });
  const count = (await walkFilesNoJunk(outDir)).length;
  return { dir: outDir, fileCount: count };
}

export async function buildDeployZip(rootDir, outPath) {
  await buildSite(rootDir);
  const distDir = path.join(rootDir, 'dist');
  const entries = [];
  for (const full of await walkFilesNoJunk(distDir)) {
    const rel = path.relative(distDir, full).split(path.sep).join('/');
    const st = await stat(full);
    entries.push({ name: rel, data: await readFile(full), mtime: st.mtime });
  }
  const zipBuf = createZipBuffer(entries);
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, zipBuf);
  return { zipPath: outPath, bytes: zipBuf.length, fileCount: entries.length };
}

/** mode: 'zip' | 'dir' | 'both' */
export async function exportSite(rootDir, { mode = 'zip', destDir } = {}) {
  rootDir = path.resolve(rootDir);
  destDir = path.resolve(destDir || path.dirname(rootDir));
  if (!['zip', 'dir', 'both'].includes(mode)) throw new Error('未知导出模式：' + mode);
  const build = await buildSite(rootDir);
  const out = { mode, missing: build.missing, destDir };
  if (mode === 'zip' || mode === 'both') {
    out.zip = await buildDeployZip(rootDir, path.join(destDir, ZIP_NAME));
  }
  if (mode === 'dir' || mode === 'both') {
    out.folder = await exportUploadDir(rootDir, destDir);
  }
  return out;
}

async function main() {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const mIdx = process.argv.indexOf('--mode');
  const mode = mIdx !== -1 && process.argv[mIdx + 1] ? process.argv[mIdx + 1] : 'zip';
  const dIdx = process.argv.indexOf('--dest');
  const destDir = dIdx !== -1 && process.argv[dIdx + 1] ? process.argv[dIdx + 1] : undefined;
  const r = await exportSite(rootDir, { mode, destDir });
  console.log(`✓ 已生成最新网站成品（dist/ 同步更新，共 ${r.zip ? r.zip.fileCount : r.folder.fileCount} 个文件）`);
  if (r.zip) console.log(`✓ 部署压缩包：${r.zip.zipPath}`);
  if (r.folder) console.log(`✓ 上传文件夹：${r.folder.dir}（里面的文件直接上传，无需解压）`);
  if (r.missing.length) {
    console.log('⚠️  以下本地引用文件未找到，请检查路径：');
    r.missing.forEach(m => console.log(`   - ${m.page} -> ${m.ref}`));
  }
}

function isMain() {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
}
if (isMain()) {
  main().catch(err => { console.error('导出失败：', err.message); process.exit(1); });
}
