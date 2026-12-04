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
const MENU_SRC = path.join(SOURCE, "menu-original.png");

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

  // Icons from logo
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

async function processMenu() {
  const meta = await sharp(MENU_SRC).metadata();
  let quality = 85;
  let buf;
  let attempts = 0;

  while (attempts < 8) {
    buf = await sharp(MENU_SRC)
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();

    if (buf.length <= 500 * 1024 || quality <= 60) break;
    quality -= 5;
    attempts += 1;
  }

  await fs.promises.writeFile(path.join(ASSETS, "menu.jpg"), buf);
  const outMeta = await sharp(buf).metadata();

  console.log(
    `✅ Menu: ${meta.width}×${meta.height} → ${outMeta.width}×${outMeta.height}, ` +
      `${(buf.length / 1024).toFixed(1)} KB (q=${quality})`
  );

  return { width: outMeta.width, height: outMeta.height, bytes: buf.length };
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
  if (!fs.existsSync(LOGO_SRC) || !fs.existsSync(MENU_SRC)) {
    console.error("❌ ملفات المصدر غير موجودة في source/");
    process.exit(1);
  }

  await ensureDirs();
  copyFonts();
  await processLogo();
  const menuDims = await processMenu();
  console.log("✅ Assets build complete", menuDims);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
