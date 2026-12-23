# التفعيل الكامل للـ CI/CD — سيرفر التنبيهات `trademaster-push`

## ما اللي بيشتغل فورًا من غير أي خطوة منك؟

كل push بيلمس `src/` أو `workers/push/` بيعمل الآتي تلقائيًا (workflow اسمه **Deploy push worker**):

1. يبني `engine.generated.js` من **نفس ملفات التطبيق** — نفس المؤشرات ونفس الإشارات بالبايت.
2. يشغّل 82 اختبار للسيرفر (المحرك + sigstats + siglog).
3. لو المحرك المولّد مختلف عن المرفوع — يرفع نسخة محدّثة بنفسه (برسالة `[skip ci]` فلا تكرار لا نهائي).
4. النشر الفعلي على Cloudflare **متوقف لحد ما تخلّص الخطوتين اللي تحت** — الفحوص والبناء شغالين ويفضلون أخضر.

## ليه السهم ده مهم؟ (سبب حقيقي مش نظري)

أول فحص للنظام كشف إن `engine.generated.js` المرفوع كان لسه فيه **MACD القديم المنحاز** —
يعني إصلاح الموجة 1 كان شغّال في المتصفح، لكن **سيرفر التنبيهات كان بيحسب بالإشارة القديمة**
والتنبيهات الخادمية للإشارات كانت هتطلع مختلفة عن اللي في التطبيق.

مع الـ workflow ده المستحيل بيتكرر: المحرك بيتبني من مصادر التطبيق نفسها قبل أي نشر،
والاختبارات لازم تعدّي الأول، ولو حد رفع محرك قديم بالنسيان السطر التالت يصلّحه لوحده.

## الخطوة 1 — كمّل `wrangler.toml` (مرة واحدة)

1. Cloudflare Dashboard → **Workers & Pages** → `trademaster-push` → **Settings** →
   انسخ معرّف الـ KV namespace المربوط باسم `SUBS`.
2. حط المعرّف مكان `PUT_YOUR_KV_NAMESPACE_ID_HERE` في `workers/push/wrangler.toml`.
3. `ALLOWED_ORIGIN`: لو سايبه فاضي السيرفر بيرد لأي موقع (ده الوضع الحالي).
   عايز تحصّنه؟ حط رابط موقعك، مثال:
   `ALLOWED_ORIGIN = "https://your-site.pages.dev"` (أكثر من origin مفصولة بفواصل).
4. تنبيه مهم: أول نشر آلي هيطابق متغيرات الـ worker على قيم `wrangler.toml` —
   اتأكد إنها مطابقة لقيم الداشبورد الحالية (`ALLOWED_ORIGIN` و `VAPID_SUBJECT`).
   الأسرار (`VAPID_PUBLIC` / `VAPID_PRIVATE` / `PUSH_KEY`) مش بتتأثر بالنشر — بتفضل زي ما هي.

## الخطوة 2 — ضيف سرّين في GitHub (مرة واحدة)

`Repo → Settings → Secrets and variables → Actions → New repository secret`:

| الاسم | منين تجيب القيمة |
|---|---|
| `CLOUDFLARE_API_TOKEN` | dash.cloudflare.com → My Profile → API Tokens → قالب **Edit Cloudflare Workers** |
| `CLOUDFLARE_ACCOUNT_ID` | صفحة Workers & Pages الرئيسية → Account ID (على يمين الصفحة) |

## الخطوة 3 — جرّب

GitHub → **Actions** → **Deploy push worker** → **Run workflow**.
أول تشغيل ناجح = من ساعتها أي تعديل على المؤشرات أو الإشارات في `src/` بيوصلك
على سيرفر التنبيهات تلقائيًا بعد الاختبارات — من غير ما تفتح طرفية خالص.

## بديل من غير Secrets: Cloudflare Workers Builds

نفس طريقة `yahoo-relay`: Workers & Pages → **Create → Connect to Git** → نفس الريبو →
**Root directory**: `workers/push` → Build command: `npm ci && npm run build-engine` →
Deploy command: `npx wrangler deploy`.

فعّل **طريقة واحدة بس** — لو شغّلت الاتنين ممكن ينشروا فوق بعض.
(طريقة GitHub Actions أنصح بيها: الاختبارات بتشتغل قبل النشر، وحماية الـ wrangler.toml
مدمجة، وكل حاجة موثّقة في مكان واحد.)
