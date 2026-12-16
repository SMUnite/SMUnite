const sharp = require('sharp');
const path = require('path');

const src = path.join(__dirname, '..', 'public', 'SMUnite_Login_Logo.png');
const targets = [
  { out: '../public/icon-192.png', size: 192 },
  { out: '../public/icon-512.png', size: 512 },
  { out: '../public/apple-touch-icon.png', size: 180 },
];

(async () => {
  for (const t of targets) {
    await sharp(src)
      .resize(t.size, t.size, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toFile(path.join(__dirname, t.out));
    console.log('Written:', t.out, t.size + 'x' + t.size);
  }
})();
