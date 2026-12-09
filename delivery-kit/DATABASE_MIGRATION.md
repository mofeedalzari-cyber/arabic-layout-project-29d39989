# نقل البيانات دون لمس المصدر
## الحصول على النسخة المصرح بها
من Lovable: More → Database → Manage → Settings → Export project data → Export data، ثم Database → Export → Start export. نزّل الملف من البريد أو More → Storage. التصدير يتضمن بنية القاعدة وبياناتها وAuth وتجزئات كلمات المرور، ولا يتضمن ملفات Storage أو الأسرار أو إعدادات مزوّدات الدخول أو كود الوظائف. الحد الموثق: تصدير واحد كل 24 ساعة، حتى 500 GiB.
لا يوجد تصدير رسمي ضمن هذه الحزمة؛ database_schema.sql وdatabase_data.sql وdatabase_full.backup لم تنشأ لأن استخراجها لم يُتح. لا يوجد ملف وهمي بديل.
## حفظ خاص
احفظ التصدير خارج مجلد المشروع وGit بصلاحيات المالك فقط وعلى قرص مشفر. لا ترفع النسخة أو تقريرها أو تجزئات كلمات المرور في المحادثة أو GitHub. عند تجميع نسخة بيانات استخدم حاوية مشفرة بأداة موثوقة مثل age مع مفتاح المستلم العام؛ ZIP العادي ليس تشفيرًا. الحزمة المسلّمة للمصدر فقط.
## فحص محلي أولًا
```sh
python3 migration-kit/migration_tool.py inspect --export /PRIVATE/official-export.sql --output /PRIVATE/inspection.json
```
الصيغة المدعومة SQL PostgreSQL أو custom PGDMP أو gzip لهما فقط؛ إذا كان التصدير الرسمي بصيغة مختلفة لا تعِد تسميته، راجع الإجراء الرسمي. JSON ليس نسخة كاملة.
بعد مراجعة المصدر الرسمي ونطاق Auth والبنية والتوافق، خذ SHA256 من تقرير الفحص:
```sh
python3 migration-kit/migration_tool.py prepare-plan --export /PRIVATE/official-export.sql --output /PRIVATE/plan.json --approved-sha256 SHA256 --official-export --auth-reviewed --schema-reviewed --compatibility-reviewed
```
استبدل المسارات وSHA256 بقيمك المحلية الصحيحة؛ ليست ملفات مرفقة. هذه الأعلام إقرار مراجعة، لا فحص آلي للتوافق.
اضبط TARGET_* في جلسة التشغيل وفق .env.example؛ ملف .env ليس محمّلًا تلقائيًا من أدوات Python. ضع كلمة مرور الوجهة في PGPASSFILE خاص خارج المشروع، لا في سطر الأوامر.
```sh
./restore-database.sh --plan /PRIVATE/plan.json
./restore-database.sh --plan /PRIVATE/plan.json --execute --approve-target TARGET_REF --approve-sha256 SHA256 --ack-new-empty-project --receipt /PRIVATE/receipt.json
./verify-database.sh --baseline /PRIVATE/export-time-baseline.json --output /PRIVATE/verification.json
```
الأمر الأول قراءة فقط؛ الثاني يستورد إلى الوجهة الجديدة بعد موافقتك. على Windows استخدم ملفات .ps1 المقابلة. لا يُنفّذ استيراد في إعداد الحزمة.
## الحسابات والملفات
لا تنشئ Auth users من جديد؛ الحفاظ على UUID والتجزئات من التصدير الرسمي يتيح استمرار كلمات المرور إذا نجحت استعادة Auth واختبارها. الجلسات القديمة غير مضمونة بسبب مفاتيح التوقيع والرموز؛ توقع تسجيل دخول جديد دون إعادة تعيين كلمات المرور. لا تختبر كلمة مرور لم يعط صاحبها إذنًا باستخدامها.
نزّل الملفات الخاصة من More → Storage بالأسماء والمسارات الأصلية؛ راجع migration-kit/storage/README_AR.md. الأداة لا تضمن حفظ UUID/التاريخ/الملكية لصفوف Storage عبر الرفع؛ راجع توافق بيانات الملف قبل التنفيذ.
## المزامنة النهائية
المصدر يظل يعمل، لذا جرد سابق لا يثبت تطابق النسخة النهائية. قبل الانتقال وافق على نافذة مستقلة لضبط الكتابات وتصدير نهائي ومقارنة كاملة؛ لا تدمج مبيعات ومدفوعات يدويًا ولا تعِد استيراد فوق وجهة مستعملة. الانتقال ممنوع حتى قبول الفروق وتأكيد المالك.
