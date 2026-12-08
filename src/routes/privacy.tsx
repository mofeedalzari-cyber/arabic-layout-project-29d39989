import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "سياسة الخصوصية — كرتي" }, { name: "description", content: "كيف يجمع تطبيق كرتي البيانات ويستخدمها ويحميها." }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main dir="rtl" className="mx-auto max-w-2xl p-6 space-y-5 text-sm leading-7">
      <h1 className="text-2xl font-bold">سياسة الخصوصية — كرتي</h1>
      <p>كرتي تطبيق لإدارة وبيع كروت شبكات الواي فاي للمناديب وأصحاب الشبكات. توضح هذه الصفحة البيانات التي نجمعها وسبب جمعها.</p>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">البيانات التي نجمعها</h2>
        <ul className="list-disc pr-5 space-y-1">
          <li>بيانات الحساب: الاسم ورقم الهاتف وكلمة المرور (محفوظة مشفّرة).</li>
          <li>بيانات العمل: الزبائن (الاسم ورقم واتساب)، المبيعات، الكروت، الطلبات والمدفوعات.</li>
          <li>جهات الاتصال: عند ضغطك على زر اختيار جهة اتصال فقط، نقرأ اسم ورقم الجهة التي تختارها لإضافتها كزبون. لا نرفع دفتر جهاتك ولا نعدّله.</li>
          <li>رمز الإشعارات للجهاز لإرسال تنبيهات الطلبات والمبيعات.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">الاستخدام والمشاركة</h2>
        <p>تُستخدم البيانات لتشغيل التطبيق فقط، وتظهر بيانات المندوب وزبائنه ومبيعاته لصاحب الشبكة التي ينتمي إليها. لا نبيع البيانات ولا نشاركها للإعلانات. الإشعارات تُرسل عبر Firebase Cloud Messaging من Google.</p>
        <p>يسجل موقعنا إحصاءات زيارات عامة (الصفحات، الدولة، نوع الجهاز والمتصفح، سرعة التحميل والأخطاء) دون ملفات تعريف ارتباط ودون تحديد هويتك. Lovable تجمع هذه البيانات لنا، و<a className="underline" href="https://lovable.dev/privacy">سياسة خصوصية Lovable</a> توضح طريقة تعاملها معها. يضع مزود الاستضافة ملف تعريف ارتباط واحدًا ضروريًا يضمن تحميل الصفحات من نفس نسخة الموقع، ولا يحمل أي معلومات عنك وينتهي خلال 7 أيام.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">الحماية والاحتفاظ</h2>
        <p>تُنقل البيانات بشكل مشفّر ويقتصر الوصول عليها حسب صلاحية كل حساب. نحتفظ بالسجلات المالية (المبيعات والمدفوعات) لأنها مطلوبة لحسابات الشبكة.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">حذف الحساب</h2>
        <p>يمكنك حذف حسابك من داخل التطبيق: الإعدادات ← حذف الحساب، أو من <Link to="/delete-account" className="underline">صفحة حذف الحساب</Link>. يُوقف الحساب ويُحذف الاسم والرقم ورمز الإشعارات، وتبقى السجلات المالية محفوظة.</p>
      </section>
    </main>
  );
}
