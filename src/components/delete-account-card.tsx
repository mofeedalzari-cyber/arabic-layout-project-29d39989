import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserX } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";

const ERRORS: Record<string, string> = {
  wrong_password: "كلمة المرور غير صحيحة",
  owner_account: "حساب صاحب الشبكة لا يُحذف من هنا، تواصل مع إدارة التطبيق",
  not_signed_in: "سجّل الدخول أولًا",
};

export function DeleteAccountCard() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy || !password || confirm.trim() !== "حذف") return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("delete_my_account", { _password: password });
      if (error) throw error;
      const res = data as { ok: boolean; error?: string };
      if (!res?.ok) {
        toast.error(ERRORS[res?.error ?? ""] ?? "تعذّر حذف الحساب");
        return;
      }
      setPassword("");
      setConfirm("");
      toast.success("تم إيقاف حسابك وإزالة الاسم والرقم من ملفك");
      await signOut();
    } catch {
      toast.error("تعذّر حذف الحساب، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="card-elegant border-0 p-5 max-w-md mt-6 space-y-3">
      <div className="flex items-center gap-2 font-bold text-destructive">
        <UserX className="h-5 w-5" /> حذف الحساب
      </div>
      <p className="text-sm text-muted-foreground">
        يُوقف حسابك نهائيًا ولن تستطيع الدخول به، ويُحذف اسمك ورقمك من الحساب. تبقى المبيعات
        والمدفوعات والسجلات المالية محفوظة لدى الشبكة لإتمام حسابات الشبكة وتسوية الحقوق.
      </p>
      {!open ? (
        <Button variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
          أريد حذف حسابي
        </Button>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="del-pass">كلمة المرور الحالية</Label>
            <Input id="del-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="del-confirm">اكتب «حذف» للتأكيد</Label>
            <Input id="del-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={busy || !password || confirm.trim() !== "حذف"} onClick={submit}>
              {busy ? "جارٍ الحذف..." : "حذف حسابي نهائيًا"}
            </Button>
            <Button variant="ghost" onClick={() => { setOpen(false); setPassword(""); setConfirm(""); }}>إلغاء</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
