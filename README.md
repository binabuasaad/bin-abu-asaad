# بن أبو أسعد — موقع المنيو

موقع ثابت (Static) من صفحة واحدة لعرض منيو قهوة **بن أبو أسعد**، مع مولّد باركود QR للطباعة والمشاركة. لا يحتاج سيرفرًا ولا قاعدة بيانات.

## المتطلبات

- [Node.js](https://nodejs.org/) (LTS)

## التشغيل لأول مرة

```bash
npm install
node tools/build-assets.js
```

## معاينة الموقع محليًا

```bash
npx serve docs
```

ثم افتح الرابط الذي يظهر في الطرفية (عادةً `http://localhost:3000`).

## تغيير المنيو

1. ضع صورة المنيو الجديدة في `source/menu-original.png` (أو استبدل الملف الحالي).
2. ضع اللوغو في `source/logo-original.png` إن تغيّر.
3. نفّذ:

```bash
node tools/build-assets.js
```

ستُحدَّث الملفات داخل `docs/assets/` تلقائيًا.

## توليد الباركود QR

1. بعد نشر الموقع، ضع الرابط الحقيقي في `site.config.json` عند المفتاح `siteUrl`، **أو** مرّره مباشرة للأمر.
2. نفّذ:

```bash
npm run qr -- https://YOUR_REAL_SITE_URL/
```

المخرجات في مجلد `qr/`:

- `bin-abu-asaad-qr-color.png` / `.svg` — نسخة ذهبية/كريمية مع اللوغو
- `bin-abu-asaad-qr-bw.png` / `.svg` — أبيض وأسود للطباعة

يتحقق السكربت تلقائيًا من قابلية قراءة كل PNG قبل الانتهاء.

## النشر

انشر محتويات مجلد `docs/` على GitHub Pages أو أي استضافة ملفات ثابتة. الملف `.nojekyll` موجود لدعم GitHub Pages.
