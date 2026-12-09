import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { OwnerDeletionRequest } from "@/components/owner-deletion-request";
import { DeleteAccountCard } from "@/components/delete-account-card";

export const Route = createFileRoute("/delete-account")({
  head: () => ({ meta: [{ title: "حذف الحساب — كرتي" }, { name: "description", content: "طلب حذف حساب كرتي والتحقق من الهوية مع الحفاظ على الشبكات والسجلات المالية." }, { property: "og:title", content: "حذف حساب كرتي" }, { property: "og:description", content: "حذف حساب المندوب وطلب حذف المالك بعد مراجعة نقل الملكية." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DeleteAccountPage,
});

function DeleteAccountPage() {
  const { user, role } = useAuth();
  return (
    <main dir="rtl" className="mx-auto max-w-md p-6 space-y-4 text-sm leading-7">
      <h1 className="text-2xl font-bold">حذف حساب كرتي</h1>
      <p>لحذف حسابك سجّل الدخول ثم أكّد بكلمة المرور. يُوقف الحساب ويُحذف اسمك ورقمك ورمز الإشعارات، وتبقى المبيعات والمدفوعات محفوظة لدى الشبكة لإتمام حسابات الشبكة وتسوية الحقوق. لا يوجد حذف تلقائي للبيانات المالية.</p>
      <p>للمساعدة في الطلب والمتابعة: <a className="underline text-primary" href="https://wa.me/967778492884" target="_blank" rel="noreferrer">دعم كرتي عبر واتساب</a>. لا ترسل كلمة مرورك أو رموز الكروت إلى الدعم.</p>
      {!user ? (
        <Link to="/auth" className="underline font-bold">تسجيل الدخول</Link>
      ) : role === "admin" || role === "superadmin" ? (
        <OwnerDeletionRequest />
      ) : (
        <DeleteAccountCard />
      )}
    </main>
  );
}
