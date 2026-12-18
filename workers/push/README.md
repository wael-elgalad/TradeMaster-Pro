# TRADEMASTER PRO — سيرفر الإشعارات (Web Push)

يفحص تنبيهاتك **كل دقيقة** ويبعت إشعار لموبايلك حتى لو التطبيق مقفول.
Worker + Cron + KV على Cloudflare، بدون خدمات خارجية.

## ما يدعمه
- رموز **Binance** فقط (BTCUSDT وغيره).
- الأنواع: السعر فوق/تحت، التغير %، RSI، MACD، الحجم، الدعم/المقاومة، **إشارات BUY/SELL**.
- الإشارات من السيرفر بتحسب بنفس كود التطبيق بالظبط (`npm run build-engine` بيستخرجه من `src/`).
- غير مدعوم: تنبيهات السكريبت، وأسهم/فوركس/معادن Yahoo. التطبيق بيحذّرك لو عملت تنبيه منهم.

## النشر (مرة واحدة)
```bash
cd workers/push
npm install
npm run gen-vapid                       # يطبع VAPID_PUBLIC و VAPID_PRIVATE و PUSH_KEY
npx wrangler kv namespace create SUBS   # انسخ الـ id إلى wrangler.toml
```
في `wrangler.toml` اكتب:
- `id` الخاص بالـ KV
- `ALLOWED_ORIGIN` = رابط موقعك، مثل `https://trademaster-pro.waeldev.workers.dev`
- `VAPID_SUBJECT` = `mailto:بريدك`

```bash
npx wrangler secret put VAPID_PUBLIC
npx wrangler secret put VAPID_PRIVATE
npx wrangler secret put PUSH_KEY
npx wrangler deploy                     # يطبع رابط السيرفر
npm test                                # اختياري: 24 اختبار
```

## التفعيل في التطبيق
1. ثبّت التطبيق على الشاشة الرئيسية (مطلوب على iPhone، iOS 16.4 فأعلى).
2. القائمة «⋯» ← **إشعارات الموبايل** ← اكتب رابط السيرفر و`PUSH_KEY` ← **تفعيل**، واقبل إذن الإشعارات.
3. اضغط **تجربة الإشعارات**.
4. عند إنشاء أي تنبيه، فعّل قناة **إشعار من السيرفر**.

## ملاحظات
- **الأمان:** `PUSH_KEY` بيتخزّن في المتصفح ويحمي السيرفر من أي حد غيرك. جهاز واحد أو أكثر (حد أقصى 5). غيّره بـ `wrangler secret put PUSH_KEY` لو اتسرّب.
- **الحدود المجانية:** الخطة المجانية فيها 50 طلب خارجي لكل تشغيل، فالسيرفر بيفحص حتى 25 رمز/إطار مختلف في الدقيقة. الخطة المدفوعة ترفع الحد.
- **التأخير:** حتى دقيقة تقريباً بين حدوث الشرط والإشعار.
- **لو التطبيق مفتوح** قدامك، الإشعار بيظهر داخل التطبيق فقط، ومايتكررش كإشعار نظام.
- **Binance:** السيرفر بيستخدم `data-api.binance.vision` (مرآة البيانات العامة) لأن `api.binance.com` بيحجب بعض مواقع Cloudflare.
- لو غيّرت المؤشرات أو الإشارات في `src/`، شغّل `npm run build-engine` ثم `npx wrangler deploy` عشان السيرفر يتحدّث.
