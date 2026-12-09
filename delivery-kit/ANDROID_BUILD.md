# بناء أندرويد
معرف الحزمة الحالي com.mofeed.karti ولا يتغير. لا يوجد android/ جاهز في المصدر الحالي؛ السكربت ينشئه عند الحاجة ولا يزيل مشروعًا أصليًا موجودًا.
المتطلبات Node >=22 وJDK 21 وAndroid SDK 36 وBun. قد يتطلب تنزيل Gradle والاعتماديات اتصال إنترنت.
```sh
./build-apk.sh
./build-apk.sh --release
./build-aab.sh
```
Windows: build-apk.ps1 وbuild-aab.ps1. الافتراضي APK Debug، والإصدار الموقّع يطلب المفتاح الأصلي من المالك. ملفات APK/AAB ليست ضمن التسليم ولم تُبنَ في هذه الجولة.
اضبط VITE_APP_URL على الموقع الخارجي المعتمد قبل البناء. وفّر google-services.json الأصلي الخاص بـ com.mofeed.karti محليًا في resources/firebase/ أو GOOGLE_SERVICES_JSON في أسرار البناء. لا تضع حساب خدمة Firebase ضمن APK.
للإصدار: KARTI_KEYSTORE_PATH مسار مطلق، KARTI_KEYSTORE_PASSWORD وKARTI_KEY_ALIAS وKARTI_KEY_PASSWORD وKARTI_UPLOAD_CERT_SHA256 وANDROID_VERSION_CODE وANDROID_VERSION_NAME؛ AAB يحتاج BUNDLETOOL_PATH. App Links تحتاج KARTI_APP_SIGNING_CERT_SHA256 الفعلية من توقيع متجر Play، لا شهادة رفع مخمنة.
لا يُولَّد مفتاح جديد بديلًا عن مفتاح تحديث التطبيق. عدم توفر المفتاح يمنع إثبات تحديث آمن للإصدار السابق. يُفحص التوقيع وManifest ومكتبات 16KB بالسكربتات الحالية؛ اختبر أيضًا على جهاز حقيقي.
