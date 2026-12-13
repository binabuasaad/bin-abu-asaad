/**
 * Build optimized site assets from source images and local fonts.
 * Run: node tools/build-assets.js
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const SOURCE = path.join(ROOT, "source");
const ASSETS = path.join(ROOT, "docs", "assets");
const FONTS_OUT = path.join(ASSETS, "fonts");
const FONTS_SRC = path.join(
  ROOT,
  "node_modules",
  "@fontsource",
  "tajawal",
  "files"
);

const LOGO_SRC = path.join(SOURCE, "logo-original.png");
const MENU_FILES = [
  {
    src: path.join(SOURCE, "menu-original.png"),
    out: path.join(ASSETS, "menu-0.jpg"),
  },
  ...[1, 2, 3, 4, 5].map((n) => ({
    src: path.join(ROOT, `${n}.png`),
    out: path.join(ASSETS, `menu-${n}.jpg`),
  })),
];
const MAHD_SRC = path.join(ROOT, "مهد فاتح.png");

async function ensureDirs() {
  fs.mkdirSync(FONTS_OUT, { recursive: true });
  fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "docs", ".nojekyll"), "");
}

async function processLogo() {
  const logo512 = await sharp(LOGO_SRC)
    .resize(512, 512, { fit: "cover" })
    .png({ compressionLevel: 9 })
    .toBuffer();

  await sharp(logo512).toFile(path.join(ASSETS, "logo.png"));

  const sizes = [
    { name: "favicon.png", size: 32 },
    { name: "apple-touch-icon.png", size: 180 },
    { name: "icon-192.png", size: 192 },
    { name: "icon-512.png", size: 512 },
  ];

  for (const { name, size } of sizes) {
    await sharp(logo512)
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toFile(path.join(ASSETS, name));
  }

  console.log("✅ Logo + icons ready");
}

async function compressJpeg(srcPath, maxBytes = 450 * 1024) {
  let quality = 82;
  let buf;
  let attempts = 0;

  while (attempts < 8) {
    buf = await sharp(srcPath).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (buf.length <= maxBytes || quality <= 60) break;
    quality -= 5;
    attempts += 1;
  }

  return { buf, quality };
}

async function processMenus() {
  const results = [];

  for (const file of MENU_FILES) {
    if (!fs.existsSync(file.src)) {
      throw new Error(`Menu image missing: ${file.src}`);
    }

    const meta = await sharp(file.src).metadata();
    const { buf, quality } = await compressJpeg(file.src);
    await fs.promises.writeFile(file.out, buf);
    const outMeta = await sharp(buf).metadata();

    console.log(
      `✅ ${path.basename(file.out)}: ${meta.width}×${meta.height} → ` +
        `${outMeta.width}×${outMeta.height}, ${(buf.length / 1024).toFixed(1)} KB (q=${quality})`
    );

    results.push({
      file: path.basename(file.out),
      width: outMeta.width,
      height: outMeta.height,
      bytes: buf.length,
    });
  }

  return results;
}

async function processMahdLogo() {
  if (!fs.existsSync(MAHD_SRC)) {
    throw new Error(`Mahd logo missing: ${MAHD_SRC}`);
  }

  await sharp(MAHD_SRC)
    .resize({ width: 280, withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(path.join(ASSETS, "mahd-logo.png"));

  console.log("✅ Mahd logo ready");
}

function copyFonts() {
  const weights = [400, 500, 700, 800];
  for (const w of weights) {
    const name = `tajawal-arabic-${w}-normal.woff2`;
    const src = path.join(FONTS_SRC, name);
    const dest = path.join(FONTS_OUT, name);
    if (!fs.existsSync(src)) {
      throw new Error(`Font missing: ${src}`);
    }
    fs.copyFileSync(src, dest);
  }
  console.log("✅ Fonts copied (400/500/700/800)");
}

async function main() {
  if (!fs.existsSync(LOGO_SRC)) {
    console.error("❌ ملف اللوغو غير موجود في source/logo-original.png");
    process.exit(1);
  }

  await ensureDirs();
  copyFonts();
  await processLogo();
  const menuDims = await processMenus();
  await processMahdLogo();

  // Remove legacy single-menu / shamcash assets if present
  for (const legacy of ["menu.jpg", "shamcash.png"]) {
    const p = path.join(ASSETS, legacy);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
      console.log(`🧹 Removed legacy asset: ${legacy}`);
    }
  }

  console.log("✅ Assets build complete", menuDims);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
