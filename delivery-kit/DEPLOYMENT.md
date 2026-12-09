# النشر المستقل
## Render أو VPS
استخدم Node.js 22 أو أحدث وNITRO_PRESET=node-server؛ bun install --frozen-lockfile ثم bun run build؛ أمر التشغيل node .output/server/index.mjs. render.yaml المرفق ينظم النشر، وضُبط إصدار Node في نسخة التسليم فقط إلى 22.
## Cloudflare
استخدم NITRO_PRESET=cloudflare-module عند البناء، ثم انشر وفق wrangler.jsonc على حسابك. لا تضع ssr.external في إعداد Workers. وظائف إنشاء عمليات نظام مثل pg_dump لا تعمل داخل هذا الاستضافة؛ خدمة النسخ المستقبلية تحتاج مضيفًا مستقلًا.
## البيئة
متغيرات VITE_SUPABASE_URL وVITE_SUPABASE_PUBLISHABLE_KEY تندمج في بناء المتصفح، وSUPABASE_URL وSUPABASE_PUBLISHABLE_KEY للخادم. غيّرها في النسخة الخارجية فقط وأعد البناء؛ لا تغيّر المشروع الجاري هنا. العنوان العام VITE_SITE_URL وعنوان Android VITE_APP_URL يجب أن يكونا HTTPS وملائمين للوجهة.
احتفظ بإعدادات Firebase الأصلية المناسبة، واضبط مفاتيح الخادم في مخزن أسرار المضيف، لا ضمن VITE_* أو Git. وظائف TanStack جزء من نشر الموقع وليس supabase functions deploy. لا يوجد مجلد Edge Functions فعلي لإرساله؛ إذا توجد وظائف خارجية على حساب آخر فمصدرها وإعداداتها مطلوبان من مالكها.
لا ينتقل النطاق أو SMTP أو حساب WhatsApp أو MikroTik أو Firebase أو شهادة التوقيع تلقائيًا. الاختبار على نطاق خارجي قبل أي تحويل إنتاجي.
