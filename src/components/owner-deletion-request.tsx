import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { verifyOwnerDeletionRequest } from "@/lib/account-deletion-request.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export function OwnerDeletionRequest() {
  const verify = useServerFn(verifyOwnerDeletionRequest);
  const [password, setPassword] = useState("");
  const [successor, setSuccessor] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  async function submit() {
    if (!password || !confirm || busy) return;
    setBusy(true);
    try {
      const result = await verify({ data: { password } });
      setPassword("");
      if (!result.ok) { toast.error(result.error); return; }
      setVerified(true);
    } catch { toast.error("تعذر التحقق؛ أعد المحاولة عند توفر الاتصال"); }
    finally { setBusy(false); }
  }
  const message = `أطلب حذف حسابي في كرتي بعد التحقق من هويتي وتسوية المسؤوليات. المالك البديل المقترح: ${successor.trim() || "أحتاج مساعدة في اختيار مالك بديل"}. أطلب نقل الملكية أولًا والحفاظ على الشبكة وحسابات المناديب وجميع السجلات المالية. يرجى تأكيد استلام الطلب ومتابعته معي.`;
  return <section className="space-y-4 border-t border-border pt-5">
    <h2 className="text-lg font-bold">طلب حذف حساب المالك</h2>
    <p className="text-sm text-muted-foreground">تراجع إدارة كرتي الطلب معك وتتحقق من الهوية وموافقة المالك البديل قبل نقل الملكية. لا تُحذف الشبكة أو حسابات المناديب أو السجلات المالية، ولا يُوقف حسابك بمجرد إرسال الطلب.</p>
    {!verified ? <>
      <Label htmlFor="owner-successor">اسم أو معرّف المالك البديل المقترح (اختياري)</Label>
      <Input id="owner-successor" maxLength={120} value={successor} onChange={e => setSuccessor(e.target.value)} />
      <Label htmlFor="owner-password">كلمة المرور الحالية</Label>
      <Input id="owner-password" type="password" autoComplete="current-password" maxLength={128} value={password} onChange={e => setPassword(e.target.value)} />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} />أطلب حذف حسابي بعد نقل الملكية ومراجعة المسؤوليات، مع حفظ بيانات الغير والسجلات المالية.</label>
      <Button variant="destructive" disabled={busy || !password || !confirm} onClick={submit}>{busy ? "جارٍ التحقق…" : "التحقق ومتابعة الطلب"}</Button>
    </> : <>
      <p>تم التحقق من كلمة المرور. أرسل الطلب التالي عبر واتساب؛ لن يصل إلى الدعم حتى ترسله هناك. لا ترسل كلمة مرورك.</p>
      <Button asChild><a href={`https://wa.me/967778492884?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">إرسال الطلب ومتابعته عبر واتساب</a></Button>
    </>}
  </section>;
}
