# قاعدة البيانات
المصدر الأولي جُرد على PostgreSQL 17؛ ليس تصديرًا ولا لقطة نهائية. الملفات drizzle/schema.ts وsrc/integrations/supabase/types.ts وتاريخ الترحيلات تساعد على القراءة، لكنها لا تثبت تطابق كل دالة وسياسة في القاعدة الحية.
## مجموعات الجداول
الشبكات networks وربط المستخدمين profiles وuser_roles؛ packages وcards للمخزون؛ card_requests وrequest_payments لطلبات وتسويات المناديب؛ customers وsales وcustomer_payments لحسابات العملاء؛ user_orders وjoin_requests للطلبات؛ user_notifications وdevice_tokens وannouncements للإشعارات؛ mikrotiks للإعدادات؛ app_flags وlogs وlogin_attempts وpassword_reset_requests للحالة والتدقيق.
network_commission_settings وcommission_entries وcommission_settlements تاريخ عمولات للقراءة، لا تعاد مشغلاتها الملغاة.
Auth وStorage مخططان مُداران؛ يستعادان وفق التصدير الرسمي ومراجعة توافق الوجهة، لا عبر توليد حسابات جديدة. احفظ UUID والعلاقات والتواريخ كما وردت في التصدير.
## التحقق
قارن Tables وViews وFunctions وTriggers وIndexes وConstraints وSequences وExtensions وRLS وGRANT وRealtime وتاريخ migrations مع المصدر. جرد سابق لم يجد cron.job؛ لا يعني ذلك عدم وجود جدولة خارج القاعدة. لا تعِد تشغيل migrations فوق نسخة مستعادة بشكل أعمى.
