# دليل الأسرار الكامل — خطوة بخطوة (Secrets Setup)

الجدار الأحمر ده هو آخر خطوة قبل ما النظام يشتغل بالكامل: كل الأسرار اللي المشروع محتاجها في مكان واحد،
مترتبة بالترتيب الصح، ومعها طريقة التحقق بعد كل خطوة. لو مشيت على الدليل ده من فوق لتحت بالترتيب
هتخلص الإعداد كله في **15–20 دقيقة** تقريبًا.

> **قاعدة ذهبية:** أي مفتاح أو توكن مايتكتبش أبدًا في أي ملف داخل الريبو، ولا في رسالة تليجرام،
> ولا في screenshot. الأسرار بتتوضع بس في Cloudflare (للسيرفر) أو GitHub Secrets (للنشر الآلي).

---

## خريطة الأسرار — 6 أسرار في 3 أماكن

| # | السر | مكان الوضع | وظيفته | فين تجيب القيمة |
|---|---|---|---|---|
| 1 | `CLOUDFLARE_API_TOKEN` | GitHub Secrets | النشر الآلي للـ Worker بعد كل push | dash.cloudflare.com |
| 2 | `CLOUDFLARE_ACCOUNT_ID` | GitHub Secrets | تحديد حسابك على Cloudflare | dash.cloudflare.com |
| 3 | معرّف KV (`SUBS`) | `wrangler.toml` (مش سر) | قاعدة بيانات المشتركين والإشارات | dash.cloudflare.com |
| 4 | `TELEGRAM_BOT_TOKEN` | Cloudflare Worker secrets | إرسال الإشارات لتليجرام | @BotFather |
| 5 | `TELEGRAM_CHAT_ID` | Cloudflare Worker secrets | تحديد شات الإشارات | رابط getUpdates |
| 6 | `BYBIT_API_KEY` + `BYBIT_API_SECRET` | Cloudflare Worker secrets | التنفيذ الآلي التجريبي | Bybit Demo Trading |

الترتيب ده مقصود: نبدأ بالأسرار اللي بتخلي النشر آلي، وبعدين أسرار السيرفر، ونقفل بالتنفيذ التجريبي.

---

## الخطوة 0 — تجهيز الطرفية (مرة واحدة)

على جهازك محتاج Node.js 20 أو أحدث. بعدها سجّل دخول لـ Cloudflare من الطرفية:

```bash
node -v          # لازم 20 أو أحدث
npx wrangler login
```

هيفتح المتصفح وتضغط **Allow**. للتأكد:

```bash
npx wrangler whoami
```

المفروض يرجّع اسم حسابك و `Account ID` — **احتفظ بالـ Account ID ده**، هتحتاجه في الخطوة 1.

---

## الخطوة 1 — أسرار GitHub (النشر الآلي)

### 1.1 هات التوكن من Cloudflare

1. افتح [dash.cloudflare.com](https://dash.cloudflare.com) → أيقونة الملف الشخصي (فوق يمين) → **My Profile** → **API Tokens** → **Create Token**.
2. اختار قالب **Edit Cloudflare Workers** (القالب الجاهز — مش تعمل توكن مخصص).
3. في قسم Account Resources اختار حسابك، وفي Zone Resources سيبها زي ما هي.
4. **Continue to summary** → **Create Token** → انسخ التوكن فورًا (مش هتقدر تشوفه تاني).

### 1.2 هات الـ Account ID

1. ارجع للصفحة الرئيسية → **Workers & Pages**.
2. على يمين الصفحة (أو تحت Overview) هتلاقي **Account ID** — انسخه.

### 1.3 حطهم في GitHub

1. افتح الريبو على GitHub → **Settings** → **Secrets and variables** → **Actions**.
2. **New repository secret** — مرتين:

| Name | Secret |
|---|---|
| `CLOUDFLARE_API_TOKEN` | التوكن من 1.1 |
| `CLOUDFLARE_ACCOUNT_ID` | المعرّف من 1.2 |

### 1.4 التحقيق

GitHub → **Actions** → **Deploy push worker** → **Run workflow** (زرار Run workflow يدوي).
لو الخطوة الأخيرة عدّت من غير رسالة `deploy stays inactive` → الأسرار شغالة.
لو لسه طالعة الرسالة دي، معناها التوكن مقبول بس الانتشار مش هيحصل غير لما تخلص الخطوة 2 (الـ KV).

---

## الخطوة 2 — معرّف الـ KV في `wrangler.toml`

1. Cloudflare Dashboard → **Workers & Pages** → `trademaster-push` → **Settings** → **Bindings**.
2. انسخ **Namespace ID** بتاع الـ namespace المربوط باسم `SUBS`.
3. افتح `workers/push/wrangler.toml` واستبدل `PUT_YOUR_KV_NAMESPACE_ID_HERE` بالمعرّف الحقيقي:

```toml
[[kv_namespaces]]
binding = "SUBS"
id = "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"   # المعرّف الحقيقي هنا
```

4. اعمل commit و push — الـ workflow هيتفعّل لوحده وينشر على Cloudflare.
5. **التحقيق:** بعد نجاح الـ deploy، افتح `https://trademaster-push.<your-subdomain>.workers.dev/healthz`
   — المفروض يرجّع `ok`.
6. ملحوظة أمان: أول نشر آلي بيطابق متغيرات الـ worker على قيم `wrangler.toml` — اتأكد إن
   `ALLOWED_ORIGIN` و `VAPID_SUBJECT` في الملف مطابقين لقيم الداشبورد الحالية.
   الأسرار (`VAPID_PUBLIC` / `VAPID_PRIVATE` / `PUSH_KEY`) مش بتتأثر.

> بديل بدون GitHub Secrets: **Workers Builds** (Connect to Git — Root: `workers/push`).
> فعّل طريقة واحدة بس، مش الاتنين.

---

## الخطوة 3 — بوت تليجرام (تقريبًا 5 دقائق)

### 3.1 اعمل البوت

1. في تليجرام افتح **@BotFather** → أرسل `/newbot`.
2. اختار اسم للبوت (مثلًا `TradeMaster Alerts`) ثم username بينتهي بـ `bot`.
3. BotFather هيبعتلك **توكن** بالشكل `123456789:AAHx...` — ده `TELEGRAM_BOT_TOKEN`.

### 3.2 هات الـ chat id

1. ابعت لبوتك أي رسالة (مثلًا «سلام») — مهم، من غيرها الخطوة الجاية مش هتلاقي حاجة.
2. افتح في المتصفح (استبدل `<TOKEN>` بالتوكن):

```
https://api.telegram.org/bot<TOKEN>/getUpdates
```

3. في الرد هتلاقي `"chat":{"id": 123456789}` — الرقم ده هو `TELEGRAM_CHAT_ID`.

### 3.3 حطهم على السيرفر

من جذر الريبو:

```bash
cd workers/push
npx wrangler secret put TELEGRAM_BOT_TOKEN   # الصق التوكن واضغط Enter
npx wrangler secret put TELEGRAM_CHAT_ID     # الصق الرقم واضغط Enter
```

**التحقيق:** من التطبيق → القائمة → **سجل الإشارات الحي** → **اختبار الاتصال** —
المفروض توصلك رسالة تجربة على تليجرام خلال ثوانٍ.

---

## الخطوة 4 — مفاتيح Bybit التجريبية (تقريبًا 5 دقائق)

> النظام مبني بحيث مفيش أي مسار لحساب حقيقي إطلاقًا — الرابط بيروح على
> `api-demo.bybit.com` أو `api-testnet.bybit.com` بس. متدخل أي مفتاح حساب حقيقي.

### 4.1 اعمل المفتاح

1. افتح Bybit → **Demo Trading** (فيه رصيد وهمي ~100,000 USDT)، أو اعمل حساب على [testnet.bybit.com](https://testnet.bybit.com).
2. إعدادات حساب الـ Demo → **API Keys** → **Create New Key**.
3. التراخيص: **Read-Write** مع تفعيل **Contract** (تداول العقود) بس.
   - ❌ **ممنوع أي ترخيص سحب (Withdrawal)** — والنظام أصلاً لا يتعامل مع حساب حقيقي.
   - ميزة تقييد الـ IP مش هتنفع مع Worker سحابي (الـ IP بيتغير) — الحماية من الترخيص المحدود + السرية + الحدود.

### 4.2 حطهم على السيرفر

```bash
npx wrangler secret put BYBIT_API_KEY      # الصق المفتاح العام
npx wrangler secret put BYBIT_API_SECRET   # الصق المفتاح السري
```

### 4.3 وضع المراكز

اتأكد إن حساب الـ Demo على وضع **One-Way** (مش Hedge) — الأوامر بتتبنى على `positionIdx: 0`.

**التحقيق:** من التطبيق → قسم **«التنفيذ الآلي — Bybit (تجريبي)»** → **اختبار الاتصال** —
المفروض يرجّع «اتصال Bybit سليم» مع رصيد الـ USDT الوهمي.

---

## الخطوة 5 — التشغيل الآمن من التطبيق

لما الأسرار الأربعة تبان خضرا في الفحوصات:

1. افتح التطبيق → سجل الإشارات الحي → قسم التنفيذ الآلي.
2. اضبط حدود البداية:

| الإعداد | اقتراح بداية |
|---|---|
| المخاطرة % للصفقة | 0.5–1% |
| أقصى قيمة صفقة $ | 200–500 |
| أقصى صفقات / يوم | 2–3 |
| حد خسارة اليوم (R) | −2 إلى −3 |

3. فعّل **«تشغيل التنفيذ الآلي»** → احفظ.
4. من ساعة دي: أي إشارة كريبتو جديدة (USDT/USDC) هتتنفذ تجريبيًا فورًا + رسالة تليجرام.
   إشارات الأسهم/الذهب/الفوركس (Yahoo) **مش** هتتنفذ على Bybit — بتتسجل وبتوصلك تليجرام بس.

---

## قائمة تحقق نهائية

- [ ] `npx wrangler whoami` بيرجّع حسابي
- [ ] `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` في GitHub Secrets
- [ ] معرّف `SUBS` الحقيقي في `wrangler.toml` (مفيش placeholder)
- [ ] `/healthz` على الـ Worker بيرجّع `ok`
- [ ] `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` على السيرفر واختبار الاتصال بيوصل
- [ ] `BYBIT_API_KEY` + `BYBIT_API_SECRET` (demo، من غير سحب) واختبار الاتصال بيرجّع الرصيد
- [ ] وضع المراكز One-Way
- [ ] الحدود مضبوطة والـ kill switch متاح من التطبيق

---

## استكشاف الأخطاء الشائعة

| المشكلة | السبب الأرجح | الحل |
|---|---|---|
| `getUpdates` بيرجّع فاضي | معملتش تبعت أي رسالة للبوت الأول | ابعت للبوت أي رسالة وحاول تاني |
| اختبار تليجرام فاشل | التوكن غلط أو الـ secret مش منزل بعد الـ deploy | أعد `wrangler secret put` ثم `wrangler deploy` |
| Bybit: `10001 permission denied` | المفتاح من غير ترخيص Contract | أعد إنشاء المفتاح بترخيص قراءة + تداول |
| Bybit: `10002 invalid api key` | سر غلط أو مفتاح حساب حقيقي بالغلط | استخدم مفاتيح الـ Demo حصرًا |
| الـ deploy بيقف عند KV placeholder | `wrangler.toml` لسه فيه `PUT_YOUR_KV_...` | حط المعرّف الحقيقي (الخطوة 2) |
| رسالة `deploy stays inactive` | أسرار GitHub لسه مش متظبطة | الخطوة 1.3 |
| رسالتين تليجرام متكررين | فعّلت GitHub Actions + Workers Builds مع بعض | فعّل طريقة نشر واحدة بس |

---

## بعد شهر تجريبي

لما السجل يبان: **30+ صفقة مغلقة، وحد الثقة السفلي فوق الصفر، ونصيحة إيجابية** في «سجل الإشارات الحي» —
قولنا، ووضع الحساب الحقيقي هيتضاف **بموافقتك** مع مراجعة أمنية إضافية وخطوة تأكيد منفصلة لكل أمر.
لحد ساعتها، النظام الحالي مش مصمم لأي مفتاح حساب حقيقي.
