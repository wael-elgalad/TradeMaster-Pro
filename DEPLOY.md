# دليل نشر TRADEMASTER PRO — GitHub + Cloudflare

هذا المشروع **تطبيق ويب ثابت بالكامل** (ملف HTML واحد بدون خادم)، لذلك النشر على Cloudflare Pages مجاني تمامًا ومثالي له. هذا الدليل يشرح كل خطوة.

> ملاحظة أمانة: الكريبتو يعمل مباشرة **live** من Binance، والعملات الأجنبية تعمل من البنك المركزي الأوروبي (ECB) مباشرة — كلاهما يفتح من المتصفح بدون أي خادم. أسهم/مؤشرات/سلع تحتاج وسيط Yahoo (اختياري، مشروح في القسم 3) وإلا تعرض بيانات **DEMO** مع وسام واضح.

---

## 1. المستودع على GitHub

المستودع: **https://github.com/wael-elgalad/TradeMaster-Pro**

هيكل المشروع:

```
TradeMaster-Pro/
├── trademaster-pro.html      ← التطبيق كامل (ملف واحد، يعمل مباشرة)
├── index.html                ← صفحة تحويل للجذر (/)
├── _redirects                ← Cloudflare Pages: يقدم التطبيق على /
├── _headers                  ← ترويسات أمان بسيطة
├── relay.mjs                 ← وسيط Yahoo محلي (اختياري، Node 18+)
├── build.sh                  ← إعادة بناء الملف الواحد من src/
├── src/                      ← المصدر النمطي (27 ملفًا)
├── workers/yahoo-relay/      ← نسخة Cloudflare Worker من وسيط Yahoo
├── README.md / README_AR.md / ARCHITECTURE.md / DEPLOY.md / LICENSE
├── .github/workflows/ci.yml        ← فحص تلقائي (إعادة بناء + مطابقة الملف المرفوع + صياغة JS)
└── .github/workflows/build-app.yml ← بناء تلقائي: يعيد توليد trademaster-pro.html من src/ ويرفعه بنفسه
```

---

## 2. النشر على Cloudflare Pages (مجاني)

### الطريقة أ — الربط بـ GitHub (الأفضل: نشر تلقائي مع كل تحديث)

1. ادخل إلى **https://dash.cloudflare.com** → من القائمة الجانبية اختر **Workers & Pages**.
2. اضغط **Create** ثم تبويب **Pages** ثم **Connect to Git**.
3. اختر **GitHub** وافق على الوصول، ثم اختر مستودع **wael-elgalad/TradeMaster-Pro**.
4. في إعداد البناء (Build configuration):
   - **Framework preset:** `None`
   - **Build command:** اتركه **فارغًا** (لا يوجد خطوة بناء — التطبيق ملف جاهز)
   - **Build output directory:** `/`
5. اضغط **Save and Deploy**.
6. بعد أقل من دقيقة ستحصل على رابط مثل:
   `https://trademaster-pro.pages.dev`

من هذه اللحظة: أي `push` جديد على الفرع `main` سيعيد النشر **تلقائيًا** — لا تحتاج رفع أي شيء يدويًا مرة أخرى.

### الطريقة ب — رفع مباشر بدون ربط Git (أسرع تجربة أولى)

1. **Workers & Pages** → **Create** → **Pages** → **Upload assets** (بدل Connect to Git).
2. أنشئ مجلدًا على جهازك وانسخ إليه: `trademaster-pro.html` + `_redirects` + `_headers` + `index.html`.
3. اسحب المجلد وأفلته في النافذة، أعطِ المشروع اسمًا مثل `trademaster-pro`، ثم **Deploy site**.

> رابط الموقع سيكون `https://<اسم-المشروع>.pages.dev` — افتحه وابدأ العمل فورًا. إذا أردت نطاقًا خاصًا: إعدادات المشروع → **Custom domains**.

---

## 3. (اختياري لكن مستحسن) تفعيل الأسهم والمؤشرات على النسخة السحابية — عبر Cloudflare Worker

ملف `relay.mjs` المحلي سيرفر Node — لا يعمل على Pages. لذلك جهزنا نسخة طبق الأصل تعمل على **Cloudflare Workers** بنفس الواجهة تمامًا، فتصلح بديلًا مباشرًا في إعدادات التطبيق.

النشر يأخذ دقيقتين:

```bash
npm install -g wrangler     # أو استخدم npx wrangler
wrangler login              # يفتح المتصفح لتأكيد الدخول لحسابك في Cloudflare
cd workers/yahoo-relay
wrangler deploy
```

سيطبع Wrangler رابطًا مثل:
`https://yahoo-relay.<حسابك>.workers.dev`

ثم داخل التطبيق:
قائمة الملف الشخصي (الأفاتار) → **Data relay** → الصق رابط الـ Worker → **Test → Save**.

✅ النتيجة: الأسهم والمؤشرات والسلع والعقود على نسخة `pages.dev` تصبح **LIVE · Yahoo Finance** بدل DEMO.

**التحقق من الـ Worker من الطرفية:**
```bash
curl "https://yahoo-relay.<حسابك>.workers.dev/?q=https%3A%2F%2Fquery1.finance.yahoo.com%2Fv8%2Ffinance%2Fchart%2FAAPL%3Frange%3D1d%26interval%3D5m"
```

> الخطة المجانية: **100,000 طلب/يوم** — أكثر من كافية للاستخدام الشخصي. الـ Worker لا يحتاج أي أسرار أو مفاتيح.

---

## 4. ماذا يعمل وماذا لا يعمل على النسخة السحابية (بصراحة)

| العنصر | على Cloudflare |
|---|---|
| التطبيق كامل (رسوم، مؤشرات، SMC، TradeScript، اختبار استراتيجيات…) | ✅ يعمل 100% |
| كريبتو — Binance REST + WebSocket | ✅ live مباشرة |
| عملات أجنبية يومي/أسبوعي/شهري — ECB | ✅ live مباشرة |
| أسهم/مؤشرات/سلع — Yahoo | ✅ live بعد نشر الـ Worker (قسم 3) |
| أسهم/مؤشرات/سلع بدون وسيط | ⚠️ DEMO بوسام صادق (لا نتظاهر بالعكس) |
| بريد/تليجرام للتنبيهات، تسجيل دخول، مزامنة بين الأجهزة | ❌ تحتاج مرحلة الخادم (موضحة في ARCHITECTURE.md) |

**ملاحظات صادقة:**
1. بعض الشبكات/الدول تحجب `binance.com` — عندئذ ينزل التطبيق تلقائيًا وبشفافية: WebSocket → REST polling → بيانات محاكاة، ويوضح كل خطوة في شريط الحالة (`DEMO · SIMULATED DATA`).
2. Yahoo قد يغيّر واجهته أحيانًا؛ الوسيط يتحقق من قائمة النطاقات المسموحة فقط (`query1/query2.finance.yahoo.com`) ولا يفتح أي نطاق آخر.
3. كل بياناتك (رسومات، سكربتات، تنبيهات، محفظة) محفوظة في `localStorage` داخل متصفحك — لا شيء يُرفع لأي خادم. للانتقال بين الأجهزة استخدم التصدير/الاستيراد JSON من قائمة الشعار.

---

## 5. التحديث لاحقًا

- **لو مربوط بـ Git (الطريقة أ):** عدّل الملفات، `git push`، وCloudflare ينشر تلقائيًا.
- **البناء التلقائي (الأفضل — لا بناء يدوي بعد اليوم):** عند تعديل أي ملف في `src/` أو `build.sh` يُشغَّل تلقائيًا workflow باسم **Build single-file app** في تبويب Actions: يعيد تشغيل `build.sh`، يولّد `trademaster-pro.html`، ويرفع الناتج بنفسه على `main` (المرسل: `github-actions[bot]`)، وبعدها ينشر Cloudflare فورًا. الشرط لمرة واحدة: Settings → Actions → General → Workflow permissions = **Read and write**. يمكن أيضًا تشغيله يدويًا من تبويب Actions → **Run workflow**.
- **بناء يدوي (إن احتجته):** `bash build.sh` محليًا ثم ادفع الناتج.
- فحص CI يعمل على كل تحديث: يعيد البناء من `src/` ويتأكد أن `trademaster-pro.html` المرفوع مطابق للمصدر وصياغة JS سليمة. لو رُفع `src/` والـ HTML على دفعتين منفصلتين قد يظهر تشغيل CI أحمر مؤقتًا بين الدفعتين — المعيار هو آخر تشغيل بعد اكتمال الرفع.
