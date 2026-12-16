/**
 * Pure Node.js PNG generator — no external dependencies.
 * Writes solid-color PNGs with a minimal white pixel-art "SM" overlay.
 * Uses raw PNG chunk construction with zlib deflate.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Brand colors
const BG_R = 0x29, BG_G = 0x29, BG_B = 0x74;
const FG_R = 0xFF, FG_G = 0xFF, FG_B = 0xFF;

// Pixel-art "SM" at ~8px per cell, designed on a 20-wide x 14-tall grid
// 1 = white, 0 = background
const SM_PATTERN = [
  [0,1,1,1,0, 0,0, 1,0,0,0,1, 0, 1,0,0,0,1, 0,0],
  [1,0,0,0,1, 0,0, 1,1,0,0,1, 0, 1,1,0,0,1, 0,0],
  [1,0,0,0,0, 0,0, 1,0,1,0,1, 0, 1,0,1,0,1, 0,0],
  [0,1,1,1,0, 0,0, 1,0,0,1,1, 0, 1,0,0,1,1, 0,0],
  [0,0,0,0,1, 0,0, 1,0,0,0,1, 0, 1,0,0,0,1, 0,0],
  [1,0,0,0,1, 0,0, 1,0,0,0,1, 0, 1,0,0,0,1, 0,0],
  [0,1,1,1,0, 0,0, 1,0,0,0,1, 0, 1,0,0,0,1, 0,0],
];

function crc32(buf) {
  const table = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c;
    }
    return t;
  })();
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function uint32BE(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0, 0);
  return b;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = uint32BE(data.length);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBytes = uint32BE(crc32(crcInput));
  return Buffer.concat([len, typeBytes, data, crcBytes]);
}

function generatePNG(size) {
  const w = size, h = size;

  // Build raw pixel data: each row is filter byte (0) + RGB triples
  const rawRows = [];

  // Scale the SM pattern to fit nicely in the icon
  const patternRows = SM_PATTERN.length;        // 7
  const patternCols = SM_PATTERN[0].length;     // 20
  const cellSize = Math.max(1, Math.floor(size / 28)); // e.g. 192/28≈6, 512/28≈18
  const smW = patternCols * cellSize;
  const smH = patternRows * cellSize;
  const offsetX = Math.floor((w - smW) / 2);
  const offsetY = Math.floor((h - smH) / 2);

  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3);
    row[0] = 0; // filter type None
    for (let x = 0; x < w; x++) {
      // Check if this pixel falls inside the SM pattern
      const px = x - offsetX;
      const py = y - offsetY;
      let isFG = false;
      if (px >= 0 && px < smW && py >= 0 && py < smH) {
        const col = Math.floor(px / cellSize);
        const row2 = Math.floor(py / cellSize);
        if (row2 < patternRows && col < patternCols && SM_PATTERN[row2][col] === 1) {
          isFG = true;
        }
      }
      const idx = 1 + x * 3;
      row[idx]     = isFG ? FG_R : BG_R;
      row[idx + 1] = isFG ? FG_G : BG_G;
      row[idx + 2] = isFG ? FG_B : BG_B;
    }
    rawRows.push(row);
  }

  const rawData = Buffer.concat(rawRows);
  const compressed = zlib.deflateSync(rawData, { level: 6 });

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(w, 0);
  ihdrData.writeUInt32BE(h, 4);
  ihdrData[8] = 8;  // bit depth
  ihdrData[9] = 2;  // color type RGB
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  const ihdr = chunk('IHDR', ihdrData);
  const idat = chunk('IDAT', compressed);
  const iend = chunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdr, idat, iend]);
}

const outDir = path.join(__dirname, 'frontend', 'public');
fs.mkdirSync(outDir, { recursive: true });

const icons = [
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'apple-touch-icon.png', size: 180 },
];

for (const { name, size } of icons) {
  const png = generatePNG(size);
  const dest = path.join(outDir, name);
  fs.writeFileSync(dest, png);
  console.log(`Written ${dest} (${png.length} bytes)`);
}

console.log('Done.');
