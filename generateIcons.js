/**
 * Dark Pattern Coroner — placeholder icon generator
 *
 * Usage (from repo root):
 *   node generateIcons.js
 *
 * This creates solid-color PNG icons at:
 *   assets/icons/icon16.png
 *   assets/icons/icon48.png
 *   assets/icons/icon128.png
 *
 * No external dependencies.
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function crc32(buf) {
  // Standard CRC-32 (IEEE 802.3)
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createSolidPng(size, rgba) {
  const [r, g, b, a] = rgba;

  // Raw scanlines: each row starts with filter byte 0.
  const row = Buffer.alloc(1 + size * 4);
  row[0] = 0x00;
  for (let x = 0; x < size; x += 1) {
    const idx = 1 + x * 4;
    row[idx] = r;
    row[idx + 1] = g;
    row[idx + 2] = b;
    row[idx + 3] = a;
  }

  const raw = Buffer.alloc(row.length * size);
  for (let y = 0; y < size; y += 1) {
    row.copy(raw, y * row.length);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); // width
  ihdr.writeUInt32BE(size, 4); // height
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function writeIcon(size, outPath, rgba) {
  const png = createSolidPng(size, rgba);
  fs.writeFileSync(outPath, png);
}

function main() {
  const outDir = path.join(__dirname, "assets", "icons");
  ensureDir(outDir);

  // Solid color close to popup palette: rgb(15,26,47)
  const rgba = [15, 26, 47, 255];
  writeIcon(16, path.join(outDir, "icon16.png"), rgba);
  writeIcon(48, path.join(outDir, "icon48.png"), rgba);
  writeIcon(128, path.join(outDir, "icon128.png"), rgba);

  // eslint-disable-next-line no-console
  console.log("[DPC] Icons generated in assets/icons/");
}

main();

