#!/usr/bin/env bash
# يجهّز خادم لينوكس لقراءة صفحات Google Scholar بمتصفح حقيقي.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

missing=0

need_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ناقص: $1"
    missing=1
  else
    echo "موجود: $1"
  fi
}

echo "فحص متطلبات جلب Google Scholar على لينوكس"
need_cmd xvfb-run

browser=""
for candidate in google-chrome-stable google-chrome chromium chromium-browser; do
  if command -v "$candidate" >/dev/null 2>&1; then
    browser="$candidate"
    break
  fi
done

if [[ -n "$browser" ]]; then
  echo "موجود: $browser"
else
  echo "ناقص: google-chrome أو chromium"
  missing=1
fi

if [[ "$missing" -eq 1 ]]; then
  cat <<'EOF'

ثبّت الحزم ثم أعد تشغيل هذا السكربت:
  sudo apt-get update
  sudo apt-get install -y xvfb fonts-liberation fonts-noto-core
  # ثم ثبّت Google Chrome أو:
  sudo apt-get install -y chromium-browser || sudo apt-get install -y chromium

EOF
fi

echo "تثبيت متصفح Playwright إن لزم"
npx playwright install chromium
npx playwright install-deps chromium || true

if [[ "$missing" -eq 1 ]]; then
  echo "اكتمل التثبيت جزئياً. أكمل الحزم الناقصة ثم أعد تشغيل المنصة."
  exit 1
fi

echo "الخادم جاهز لقراءة Google Scholar. أعد تشغيل المنصة بعد التثبيت."
echo "إذا طلبت Google تحققاً أمنياً: افتح /admin/research/scholar-verify وأكمل التحقق مرة واحدة."
