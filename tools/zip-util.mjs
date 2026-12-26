/**
 * 纯 Node 零依赖 ZIP 打包器（Mac / Windows / Linux 通用，不调用系统 zip 命令）
 * - 使用 deflate 压缩与 UTF-8 文件名标志（0x0800）
 * - 自动跳过系统垃圾文件（.DS_Store / Thumbs.db / desktop.ini / ._*. / __MACOSX）
 */
import { deflateRawSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function isJunkName(name) {
  const base = String(name).split('/').pop() || '';
  return base === '.DS_Store' || base === 'Thumbs.db' || base === 'desktop.ini' ||
    base === '__MACOSX' || base.startsWith('._') || (base.startsWith('.') && base.endsWith('.tmp'));
}

function toDosDateTime(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = Math.min(Math.max(d.getFullYear(), 1980), 2107);
  const dosTime = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
  const dosDate = (((year - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { dosTime, dosDate };
}

/**
 * entries: [{ name: 'dir/file.png', data: Buffer, mtime?: Date }]
 * 传入的 name 必须以正斜杠分隔，且位于压缩包根（不额外套顶层文件夹）。
 */
export function createZipBuffer(entries) {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let count = 0;
  const { dosTime, dosDate } = toDosDateTime(new Date());

  for (const e of sorted) {
    const cleanName = String(e.name).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanName || isJunkName(cleanName)) continue;
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data || '');
    const crc = crc32(raw);
    const compressed = deflateRawSync(raw, { level: 6 });
    const method = 8;
    const useNow = e.mtime ? toDosDateTime(e.mtime) : { dosTime, dosDate };

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(useNow.dosTime, 10);
    local.writeUInt16LE(useNow.dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4); // unix + 2.0
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(useNow.dosTime, 12);
    central.writeUInt16LE(useNow.dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(0, 30); // extra + comment lens
    central.writeUInt16LE(0, 34); // disk
    central.writeUInt16LE(0, 36); // internal attr
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + compressed.length;
    count++;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}
