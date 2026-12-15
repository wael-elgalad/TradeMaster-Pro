# تعليمات إكمال الرفع اليدوي إلى GitHub — TRADEMASTER PRO

هذه الحزمة تحتوي **الجزء المتبقي فقط** من المشروع. الجزء الأول (14 ملفًا) تم رفعه تلقائيًا إلى:
https://github.com/wael-elgalad/TradeMaster-Pro

## لماذا رفعة يدوية؟
- ملف التطبيق 447KB ووحدات `src/` مجتمعةً ~447KB — يتجاوزان حد استدعاء واجهة الرفع الآلي المتاحة هنا.
- ملفات `.github/workflows/` تتطلب صلاحية "Workflows" غير ممنوحة لإضافة GitHub الحالية.
- الرفع اليدوي بالسحب والإفلات يتجاوز الحدين معًا ويدعم المجلدات كاملة.

## المرفوع تلقائيًا بالفعل (لا تكرره)
README.md · README_AR.md · ARCHITECTURE.md · DEPLOY.md · LICENSE · .gitignore ·
_headers · _redirects · index.html · build.sh · relay.mjs · workers/yahoo-relay/ (3 ملفات)

## خطوات الرفع (دقيقتان)
1. فك ضغط هذه الحزمة على جهازك.
2. افتح المستودع ثم اضغط **Add file → Upload files**.
3. اسحب إلى صفحة الرفع: مجلد **`src/`** كاملًا + ملف **`trademaster-pro.html`**.
   - GitHub يدعم سحب المجلد كاملًا ويحافظ على المسار `src/...` تلقائيًا.
4. اكتب رسالة الـ commit مثل: `Add src modules + built app` ثم **Commit changes**.

## (اختياري) تفعيل البناء والفحص التلقائي في CI
أضف الملفين من مجلد `.github/workflows/` الموجود في هذه الحزمة:
1. **Add file → Create new file** → اكتب المسار `.github/workflows/ci.yml` → الصق المحتوى → Commit.
2. كرر نفس الشيء مع `.github/workflows/build-app.yml`.
3. عند إضافة `build-app.yml` سيعمل GitHub Actions فورًا: يبني `trademaster-pro.html` من `src/`
   ويرفع الناتج تلقائيًا إلى المستودع، ويكرر ذلك مع كل تعديل مستقبلي على `src/`.
4. ملاحظة: إذا رفعت `trademaster-pro.html` يدويًا فأنت لست بحاجة إلى CI إطلاقًا — هو تحسين مستقبلي فقط.

## بعد الرفع
اتبع خطوات النشر على Cloudflare Pages وWorker من ملف **`DEPLOY.md`** داخل المستودع.
