import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { DeleteAccountCard } from "@/components/delete-account-card";

export const Route = createFileRoute("/delete-account")({
  head: () => ({ meta: [{ title: "حذف الحساب — كرتي" }] }),
  component: DeleteAccountPage,
});

function DeleteAccountPage() {
  const { user, role } = useAuth();
  return (
    <main dir="rtl" className="mx-auto max-w-md p-6 space-y-4 text-sm leading-7">
      <h1 className="text-2xl font-bold">حذف حساب كرتي</h1>
      <p>لحذف حسابك سجّل الدخول ثم أكّد بكلمة المرور. يُوقف الحساب ويُحذف اسمك ورقمك ورمز الإشعارات، وتبقى المبيعات والمدفوعات محفوظة لدى الشبكة كما يلزم قانونيًا.</p>
      {!user ? (
        <Link to="/auth" className="underline font-bold">تسجيل الدخول</Link>
      ) : role === "admin" || role === "superadmin" ? (
        <p>حساب صاحب الشبكة لا يُحذف من هنا، تواصل مع إدارة التطبيق.</p>
      ) : (
        <DeleteAccountCard />
      )}
    </main>
  );
}
