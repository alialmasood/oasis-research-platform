# PoC: Web of Science Metrics capture

يفتح صفحة الباحث، ينتقل إلى **Metrics**، يستخرج Profile summary + Core Collection عبر DOM، ثم يحذف الصورة المؤقتة.

## بوابة الحماية (hCaptcha / Cloudflare / Sign in)

**لا نتجاوز الحماية آلياً** (لا حل CAPTCHA ولا كسر تسجيل الدخول).

الحل الصحيح مرة واحدة:

1. شغّل السكربت بوضع مرئي وانتظر يدويًا:

```powershell
cd scripts/poc-wos-screenshot-ocr
$env:WOS_POC_ALLOW_AUTOMATED='1'
# اختياري: متصفح Chrome الحقيقي غالباً أقل حظراً من Chromium
$env:WOS_BROWSER_CHANNEL='chrome'
node pipeline.mjs --authorId 3597319 --wait-human
```

2. عندما تظهر نافذة التحقق/الدخول في المتصفح: **أكملها أنت يدوياً** (ويمكن تسجيل الدخول المؤسسي).
3. السكربت ينتظر حتى تظهر `Total documents` / `H-Index` ثم يكمل الاستخراج تلقائياً.
4. الجلسة تُحفظ في `.browser-profile` — التشغيلات التالية غالباً تمر بدون سؤال.

مهلة الانتظار الافتراضية: 5 دقائق (`--wait-human-ms 600000` لإطالتها).

للتشغيل الآلي من المنصة (بدون انتظار): `--no-wait-human` — يعتمد على الجلسة المحفوظة مسبقاً.

## التشغيل الاعتيادي

```powershell
cd scripts/poc-wos-screenshot-ocr
npm install
npx playwright install chromium

$env:WOS_POC_ALLOW_AUTOMATED='1'
node pipeline.mjs --authorId 3597319
```

## المنصة

- تفعيل: `WOS_SCREENSHOT_OCR_ENABLED=true`
- TTL: `WOS_SCREENSHOT_OCR_TTL_DAYS=10`
- حذف الصور: `WOS_OCR_CLEANUP=1`
