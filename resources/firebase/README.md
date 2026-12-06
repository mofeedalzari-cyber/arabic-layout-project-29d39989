# إعداد Firebase الخاص بتطبيق Android

`google-services.json` هو ملف إعداد عميل Android المعتمد للحزمة `com.mofeed.karti`، وليس ملف حساب خدمة الإرسال.

يمكن للبناء استخدام النسخة المعتمدة هنا، أو كتابة النسخة الموجودة في سر GitHub `GOOGLE_SERVICES_JSON` وقت البناء. تُفحص الحزمة قبل النسخ إلى `android/app/`؛ وعند ضبط `FIREBASE_PROJECT_ID` تُفحص مطابقة المشروع أيضًا.

لا تضع `FIREBASE_SERVICE_ACCOUNT` أو `FIREBASE_SERVICE_ACCOUNT_JSON` أو مفتاح توقيع APK في هذا المجلد أو داخل تطبيق Android. تبقى مفاتيح الإرسال الخاصة على الخادم فقط.