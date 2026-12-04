/**
 * Generate branded QR codes (color + B/W) with logo, then verify via jsQR.
 * Usage: npm run qr -- https://example.com/
 * Or set siteUrl in site.config.json
 */
const fs = require("fs");
const path = require("path");
const QRCode = require("qrcode");
const sharp = require("sharp");
const jsQR = require("jsqr");

const ROOT = path.join(__dirname, "..");
const QR_DIR = path.join(ROOT, "qr");
const CONFIG_PATH = path.join(ROOT, "site.config.json");
const LOGO_PATH = path.join(ROOT, "docs", "assets", "logo.png");
const FALLBACK_LOGO = path.join(ROOT, "source", "logo-original.png");

const OUTPUT_SIZE = 2400;
const QUIET_ZONE = 4;
const MAX_LOGO_RATIO = 0.22;
const ERROR_CORRECTION = "H";
const VERIFY_SIZES = [400, 500, 600, 700, 800, 900, 1000, 1200];

function resolveUrl() {
  const arg = process.argv.slice(2).find((a) => !a.startsWith("-"));
  if (arg && arg.trim()) return arg.trim();

  if (!fs.existsSync(CONFIG_PATH)) {
    console.error("❌ لم يُعثر على site.config.json");
    process.exit(1);
  }
  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  const url = (config.siteUrl || "").trim();
  if (!url || url === "PUT_SITE_URL_HERE") {
    console.error(
      "❌ لم يُحدَّد رابط الموقع.\n" +
        "استخدم: npm run qr -- https://your-site.example/\n" +
        "أو ضع الرابط الحقيقي في site.config.json بدل PUT_SITE_URL_HERE"
    );
    process.exit(1);
  }
  return url;
}

function getModules(url) {
  const qrData = QRCode.create(url, { errorCorrectionLevel: ERROR_CORRECTION });
  const size = qrData.modules.size;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      row.push(!!qrData.modules.get(x, y));
    }
    rows.push(row);
  }
  return rows;
}

function moduleRects(modules, sizePx, dark) {
  const n = modules.length;
  const total = n + QUIET_ZONE * 2;
  const cell = sizePx / total;
  let shapes = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!modules[r][c]) continue;
      const x = (c + QUIET_ZONE) * cell;
      const y = (r + QUIET_ZONE) * cell;
      shapes += `<rect x="${x.toFixed(3)}" y="${y.toFixed(3)}" width="${cell.toFixed(3)}" height="${cell.toFixed(3)}" fill="${dark}"/>`;
    }
  }
  return { shapes, cell };
}

function modulesSvg(modules, { dark, light, sizePx, frameColor, frameWidth }) {
  const { shapes, cell } = moduleRects(modules, sizePx, dark);
  let frame = "";
  if (frameColor && frameWidth > 0) {
    const inset = frameWidth / 2;
    frame = `<rect x="${inset}" y="${inset}" width="${sizePx - frameWidth}" height="${sizePx - frameWidth}" fill="none" stroke="${frameColor}" stroke-width="${frameWidth}" rx="${(cell * 1.2).toFixed(2)}" ry="${(cell * 1.2).toFixed(2)}"/>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${sizePx} ${sizePx}">
  <rect width="100%" height="100%" fill="${light}"/>
  ${shapes}
  ${frame}
</svg>`;
}

async function prepareLogo(logoPx, grayscale, bg) {
  const src = fs.existsSync(LOGO_PATH) ? LOGO_PATH : FALLBACK_LOGO;
  let pipeline = sharp(src)
    .resize(logoPx, logoPx, { fit: "cover" })
    .flatten({ background: bg });

  if (grayscale) {
    pipeline = pipeline.grayscale().normalise().threshold(140);
  }

  const flat = await pipeline.png().toBuffer();
  const circle = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${logoPx}" height="${logoPx}"><circle cx="${logoPx / 2}" cy="${logoPx / 2}" r="${logoPx / 2}" fill="#fff"/></svg>`
  );

  return sharp(flat)
    .composite([{ input: circle, blend: "dest-in" }])
    .flatten({ background: bg })
    .png()
    .toBuffer();
}

async function composeVariant(modules, cfg, logoRatio) {
  const frameWidth = cfg.frameColor
    ? Math.max(4, Math.round(OUTPUT_SIZE * 0.008))
    : 0;
  const svgModules = modulesSvg(modules, {
    dark: cfg.dark,
    light: cfg.light,
    sizePx: OUTPUT_SIZE,
    frameColor: cfg.frameColor,
    frameWidth,
  });

  const qrBase = await sharp(Buffer.from(svgModules))
    .resize(OUTPUT_SIZE, OUTPUT_SIZE)
    .png()
    .toBuffer();

  const logoPx = Math.round(OUTPUT_SIZE * logoRatio);
  const pad = Math.round(logoPx * 0.22);
  const diskSize = logoPx + pad * 2;
  const ringStroke = cfg.ringColor
    ? Math.max(3, Math.round(diskSize * 0.035))
    : 0;

  const diskSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${diskSize}" height="${diskSize}">
  <circle cx="${diskSize / 2}" cy="${diskSize / 2}" r="${diskSize / 2 - 1}" fill="${cfg.light}"/>
  ${
    cfg.ringColor
      ? `<circle cx="${diskSize / 2}" cy="${diskSize / 2}" r="${diskSize / 2 - ringStroke / 2 - 1}" fill="none" stroke="${cfg.ringColor}" stroke-width="${ringStroke}"/>`
      : ""
  }
</svg>`);

  const logoBuf = await prepareLogo(logoPx, cfg.grayscaleLogo, cfg.light);
  const left = Math.round((OUTPUT_SIZE - diskSize) / 2);
  const top = left;

  const png = await sharp(qrBase)
    .composite([
      { input: diskSvg, left, top },
      { input: logoBuf, left: left + pad, top: top + pad },
    ])
    .png()
    .toBuffer();

  const logoB64 = logoBuf.toString("base64");
  const cx = OUTPUT_SIZE / 2;
  const { shapes } = moduleRects(modules, OUTPUT_SIZE, cfg.dark);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${OUTPUT_SIZE}" height="${OUTPUT_SIZE}" viewBox="0 0 ${OUTPUT_SIZE} ${OUTPUT_SIZE}">
  <rect width="100%" height="100%" fill="${cfg.light}"/>
  ${shapes}
  ${
    cfg.frameColor
      ? `<rect x="${frameWidth / 2}" y="${frameWidth / 2}" width="${OUTPUT_SIZE - frameWidth}" height="${OUTPUT_SIZE - frameWidth}" fill="none" stroke="${cfg.frameColor}" stroke-width="${frameWidth}" rx="12" ry="12"/>`
      : ""
  }
  <circle cx="${cx}" cy="${cx}" r="${diskSize / 2 - 1}" fill="${cfg.light}"/>
  ${
    cfg.ringColor
      ? `<circle cx="${cx}" cy="${cx}" r="${diskSize / 2 - ringStroke / 2 - 1}" fill="none" stroke="${cfg.ringColor}" stroke-width="${ringStroke}"/>`
      : ""
  }
  <image href="data:image/png;base64,${logoB64}" x="${left + pad}" y="${top + pad}" width="${logoPx}" height="${logoPx}"/>
</svg>`;

  return { png, svg };
}

async function verifyPng(pngBuffer, expectedUrl, label) {
  for (const size of VERIFY_SIZES) {
    const { data, info } = await sharp(pngBuffer)
      .resize(size, size, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const code = jsQR(
      new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
      info.width,
      info.height,
      { inversionAttempts: "attemptBoth" }
    );

    if (code && code.data === expectedUrl) {
      console.log(`✅ ${label}: الرابط مطابق`);
      return true;
    }
  }

  console.log(`❌ ${label}: فشل التحقق (لم يُقرأ الرابط المطلوب)`);
  return false;
}

async function writeOutputs(baseName, { png, svg }) {
  fs.mkdirSync(QR_DIR, { recursive: true });
  const pngPath = path.join(QR_DIR, `${baseName}.png`);
  const svgPath = path.join(QR_DIR, `${baseName}.svg`);
  await fs.promises.writeFile(pngPath, png);
  await fs.promises.writeFile(svgPath, svg, "utf8");
  return pngPath;
}

async function generateWithRetry(url, modules, variant) {
  const configs = {
    color: {
      dark: "#2a1608",
      light: "#fff6e0",
      frameColor: "#d4a017",
      ringColor: "#d4a017",
      grayscaleLogo: false,
      baseName: "bin-abu-asaad-qr-color",
    },
    bw: {
      dark: "#000000",
      light: "#ffffff",
      frameColor: null,
      ringColor: null,
      grayscaleLogo: true,
      baseName: "bin-abu-asaad-qr-bw",
    },
  };

  const cfg = configs[variant];
  let logoRatio = Math.min(MAX_LOGO_RATIO, 0.2);
  const minRatio = 0.1;

  while (logoRatio >= minRatio - 0.001) {
    const out = await composeVariant(modules, cfg, logoRatio);
    const pngPath = await writeOutputs(cfg.baseName, out);
    const ok = await verifyPng(out.png, url, path.basename(pngPath));
    if (ok) {
      console.log(
        `   → ${cfg.baseName}.png / .svg (logo ${(logoRatio * 100).toFixed(0)}%)`
      );
      return true;
    }
    logoRatio = Math.round((logoRatio - 0.02) * 100) / 100;
    console.log(
      `   إعادة المحاولة بحجم لوغو ${(logoRatio * 100).toFixed(0)}%...`
    );
  }
  return false;
}

async function main() {
  const url = resolveUrl();
  console.log(`🔗 الرابط: ${url}`);
  fs.mkdirSync(QR_DIR, { recursive: true });

  const modules = getModules(url);
  console.log(`📐 حجم المصفوفة: ${modules.length}×${modules.length}`);

  const okColor = await generateWithRetry(url, modules, "color");
  const okBw = await generateWithRetry(url, modules, "bw");

  if (!okColor || !okBw) {
    console.error("❌ فشل توليد أو التحقق من أحد ملفات QR");
    process.exit(1);
  }
  console.log("✅ اكتمل توليد الباركود بنجاح");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
