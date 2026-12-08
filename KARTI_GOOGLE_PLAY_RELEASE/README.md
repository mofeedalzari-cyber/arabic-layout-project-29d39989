# Karti — Google Play release workspace

هذا المجلد يجمع مخرجات مراجعة الجاهزية للنشر. لا يحتوي على أسرار أو ملفات توقيع أو مفاتيح خدمة Firebase.

## حالة المراجعة

- حزمة Android: `com.mofeed.karti`
- الحد الأدنى: Android 7.0 (API 24)
- `compileSdk` و `targetSdk`: API 36
- النسخة الحالية في الشيفرة: `versionCode 7` / `versionName 1.0.6`
- التوقيع: يجب أن يستخدم فقط مخزن مفاتيح Karti الأصلي؛ لا يُنشأ مفتاح بديل.
- لا تُرفع حزمة AAB إلى Play Console إلا بعد اعتماد المالك الصريح.

## ما قبل أي إرسال إلى Play Console

1. أكمل معلومات المطوّر القانونية والبريد وروابط الخصوصية وحذف الحساب في `POLICY_INPUTS_REQUIRED.md`.
2. نفّذ اختبارًا يدويًا على جهاز فعلي للحالات الموضحة في `TEST_REPORT.md`.
3. راجع نموذج Data safety من `DATA_SAFETY_DRAFT.md` مقابل سلوك الإصدار النهائي.
4. أكّد نموذج Financial features / payments؛ التطبيق يدير مبيعات كروت وخدمات شبكات، ولا يجب تقديم معلومات دفع غير دقيقة.
5. تأكد من عدم احتواء `release-output/` أو ملف AAB/APK على نسخة موقعة بمفتاح مختلف.

## مخرجات متوقعة

- `release-output/Karti-v<version>.aab`
- `release-output/Karti-v<version>.apk`
- نتائج `apksigner verify --verbose --print-certs`
- نتائج فحص الصلاحيات من الحزمة النهائية
