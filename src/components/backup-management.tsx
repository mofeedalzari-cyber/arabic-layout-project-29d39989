import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, Download, Upload, ShieldCheck, LockKeyhole, CalendarClock, Database, Files, Loader2, Info, RotateCcw, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { getBackupCapabilities } from "@/lib/backup-management.functions";
import { decryptBackupFile, encryptBackupFile, MAX_BACKUP_FILE_BYTES } from "@/lib/backup-encryption";
import type { BackupAction } from "@/lib/backup-navigation";

type BackupManagementProps = { action?: BackupAction | undefined; onActionHandled?: () => void };

type FileResult = { text: string; sha256: string; packagedAt: string; size: number };
type Activity = { time: string; action: string; success: boolean };
const utc = (value: string) => new Date(value).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
const sizeLabel = (size: number) => `${(size / (1024 * 1024)).toFixed(2)} MB`;

export function BackupManagement({ action, onActionHandled }: BackupManagementProps) {
  const getCapabilities = useServerFn(getBackupCapabilities);
  const access = useQuery({ queryKey: ["sa-backup-capabilities"], queryFn: () => getCapabilities(), retry: false });
  if (access.isPending) return <p role="status" className="flex items-center gap-2 p-8"><Loader2 className="h-4 w-4 animate-spin" />جارٍ التحقق من صلاحية مدير التطبيق…</p>;
  if (access.isError || !access.data) return <div role="alert" className="border border-destructive/30 p-6"><p>تعذر إتاحة مركز النسخ: {access.error?.message ?? "لم يتم التحقق من الصلاحية"}</p><Button variant="outline" className="mt-3" onClick={() => void access.refetch()}>إعادة التحقق</Button></div>;
  return <BackupWorkspace action={action} onActionHandled={onActionHandled} />;
}

function BackupWorkspace({ action, onActionHandled }: BackupManagementProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [result, setResult] = useState<FileResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [instructions, setInstructions] = useState(false);
  const [activity, setActivity] = useState<Activity[]>([]);
  const encrypted = file?.name.endsWith(".karti-backup") ?? false;

  function record(action: string, success: boolean) {
    setActivity((current) => [{ time: new Date().toISOString(), action, success }, ...current].slice(0, 20));
  }

  async function processFile() {
    if (!file || busy) return;
    setBusy(true); setError(""); setResult(null);
    try {
      if (encrypted) {
        if (file.size > MAX_BACKUP_FILE_BYTES * 2) throw new Error("الملف المشفر يتجاوز الحد المسموح");
        setStage("فك التشفير والتحقق من سلامة الملف");
        const text = await file.text();
        const verified = await decryptBackupFile(text, passphrase);
        setResult({ text, sha256: verified.sha256, packagedAt: verified.packagedAt, size: file.size });
        record("التحقق من سلامة ملف مشفر محليًا", true);
      } else {
        if (passphrase !== confirmation) throw new Error("كلمتا التشفير غير متطابقتين");
        if (file.size > MAX_BACKUP_FILE_BYTES) throw new Error("الحد الأقصى للتشفير المحلي 50 ميغابايت؛ استخدم حفظًا مشفرًا خارجيًا للملفات الأكبر");
        setStage("قراءة الملف وتشفيره");
        const bytes = new Uint8Array(await file.arrayBuffer());
        const packed = await encryptBackupFile(bytes, passphrase);
        setStage("فك تجريبي ومقارنة بصمة الملف");
        const verified = await decryptBackupFile(packed.text, passphrase);
        if (verified.sha256 !== packed.sha256) throw new Error("فشل التحقق من سلامة الملف");
        setResult({ ...packed, size: new Blob([packed.text]).size });
        record("تشفير ملف والتحقق من تطابقه محليًا", true);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر معالجة الملف");
      record("تعذر التشفير أو التحقق المحلي", false);
    } finally {
      setBusy(false); setStage(""); setPassphrase(""); setConfirmation("");
    }
  }

  async function download() {
    if (!result || busy) return;
    setBusy(true); setError(""); setStage("تجهيز الملف المشفر للحفظ");
    try {
      const { saveBlobToDevice } = await import("@/lib/native-pdf");
      const saved = await saveBlobToDevice({ blob: new Blob([result.text], { type: "application/json" }), filename: `karti-export-${result.packagedAt.replace(/[:.]/g, "-")}.karti-backup`, mimeType: "application/json", dialogTitle: "حفظ الملف المشفر" });
      record(saved.shared ? "تجهيز الملف المشفر لاختيار مكان الحفظ" : "تسليم الملف المشفر للتنزيل", true);
    } catch {
      setError("تعذر حفظ الملف؛ أعد المحاولة"); record("تعذر تنزيل الملف المشفر", false);
    } finally { setBusy(false); setStage(""); }
  }

  return <div dir="rtl" className="space-y-6 py-3">
    <section className="border-b pb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3"><Archive className="h-8 w-8 text-primary" /><div><h2 className="text-xl font-bold">النسخ الاحتياطي والاستعادة</h2><p className="mt-1 text-muted-foreground">كرتي · إدارة النسخ الشاملة</p></div></div>
        <Badge variant="secondary"><ShieldCheck className="ml-1 h-4 w-4" />مدير التطبيق الرئيسي</Badge>
      </div>
      <div className="mt-5 border-r-4 border-warning bg-warning/10 p-4 text-sm leading-7">
        <strong>الاستعادة والنسخ الشامل من إدارة Lovable فقط حاليًا.</strong>
        <p>لا يوجد اتصال بسجل النسخ الأصلي من داخل كرتي. لم يُنشأ أي تصدير أو تُستعد أي قاعدة بيانات بهذه الصفحة، ولا تُعتبر ملفات الشبكات JSON نسخًا كاملة.</p>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Button className="whitespace-normal rounded-lg" onClick={() => setInstructions(true)}><Database />إرشادات إنشاء نسخة كاملة <Info className="h-3 w-3" /></Button>
        <Button variant="outline" className="rounded-lg" disabled={!result || busy} onClick={() => void download()}><Download />تنزيل نسخة مشفرة</Button>
        <Button variant="outline" className="rounded-lg" disabled={busy} onClick={() => inputRef.current?.click()}><Upload />اختيار ملف للفحص محليًا</Button>
        <Button variant="outline" className="rounded-lg" disabled title="الاستعادة محظورة: تحتاج نسخة حديثة موثقة واختبارًا معزولًا وموافقة المالك"><RotateCcw />استعادة نسخة احتياطية</Button>
      </div>
    </section>

    <section className="grid gap-6 md:grid-cols-3">
      <div className="space-y-2"><Database className="h-5 w-5 text-primary" /><h3 className="font-bold">قاعدة البيانات والحسابات</h3><p className="text-sm leading-6 text-muted-foreground">التصدير الأصلي يشمل بنية قاعدة البيانات وبياناتها وحسابات المستخدمين وتجزئات كلمات المرور. لا يشمل الأسرار أو إعدادات مزودي تسجيل الدخول.</p></div>
      <div className="space-y-2"><Files className="h-5 w-5 text-primary" /><h3 className="font-bold">الملفات والمرفقات</h3><p className="text-sm leading-6 text-muted-foreground">لا تشملها النسخ اليومية ولا تصديرات قاعدة البيانات. يجب تنزيلها منفصلة من More → Storage وحفظها بشكل خاص.</p></div>
      <div className="space-y-2"><CalendarClock className="h-5 w-5 text-primary" /><h3 className="font-bold">النسخ التلقائي</h3><p className="text-sm leading-6 text-muted-foreground">يوفر Lovable نسخة يومية مع الاحتفاظ بما يقارب 14 يومًا كحد أقصى. موعد النسخ والجدولة الأسبوعية والشهرية والاحتفاظ المخصص غير متاحة من داخل التطبيق.</p></div>
    </section>

    <section className="border-y py-5">
      <div className="flex items-center gap-2"><LockKeyhole className="h-5 w-5 text-primary" /><h3 className="font-bold">تشفير ملف التصدير والتحقق منه</h3></div>
      <p className="mt-2 text-sm text-muted-foreground">الملف يُعالج على جهازك فقط ولا يُرفع إلى خادم أو رابط عام. التشفير AES-256-GCM؛ الحد المحلي 50 ميغابايت. احتفظ بكلمة التشفير منفصلة، فلن نستطيع استعادتها.</p>
      <input ref={inputRef} type="file" className="sr-only" aria-label="ملف التصدير أو النسخة المشفرة" disabled={busy} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setResult(null); setError(""); setPassphrase(""); setConfirmation(""); }} />
      {file ? <div className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border bg-muted/30 p-3"><span className="min-w-0 break-all font-medium">{file.name}</span><span dir="ltr" className="text-muted-foreground">{sizeLabel(file.size)}</span></div>
        <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="backup-passphrase">كلمة التشفير</Label><Input id="backup-passphrase" type="password" autoComplete="new-password" value={passphrase} disabled={busy} onChange={(event) => setPassphrase(event.target.value)} /></div>{!encrypted && <div className="space-y-2"><Label htmlFor="backup-confirmation">تأكيد كلمة التشفير</Label><Input id="backup-confirmation" type="password" autoComplete="new-password" value={confirmation} disabled={busy} onChange={(event) => setConfirmation(event.target.value)} /></div>}</div>
        <Button className="rounded-lg" disabled={busy || passphrase.length < 12 || (!encrypted && passphrase !== confirmation)} onClick={() => void processFile()}>{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{encrypted ? "فحص سلامة الملف المشفر" : "تشفير الملف والتحقق"}</Button>
      </div> : <p className="mt-4 border border-dashed p-5 text-center text-muted-foreground">لم يتم اختيار ملف تصدير بعد</p>}
      {busy && <div role="status" className="mt-4 flex items-center gap-2 text-primary"><Loader2 className="h-4 w-4 animate-spin" />{stage}</div>}
      {error && <p role="alert" className="mt-3 text-destructive">{error}</p>}
      {result && <div role="status" className="mt-4 space-y-3 border border-success/30 bg-success/5 p-4">
        <p className="flex items-center gap-2 font-semibold text-success"><CheckCircle2 className="h-5 w-5" />سلامة الملف المشفر متحققة</p>
        <dl className="grid gap-3 sm:grid-cols-2"><div><dt className="text-muted-foreground">توقيت تشفير الملف، وليس إنشاء نسخة قاعدة البيانات</dt><dd dir="ltr" className="mt-1 break-all text-right">{utc(result.packagedAt)}</dd></div><div><dt className="text-muted-foreground">حجم الملف المشفر</dt><dd dir="ltr" className="mt-1 text-right">{sizeLabel(result.size)}</dd></div><div className="sm:col-span-2"><dt className="text-muted-foreground">بصمة الملف الأصلي SHA-256</dt><dd dir="ltr" className="mt-1 break-all font-mono text-xs">{result.sha256}</dd></div></dl>
        <p className="text-sm">لم تُفحص بنية قاعدة البيانات أو توافق الإصدار أو قابلية الاستعادة. يلزم اختبار مستقل في بيئة معزولة؛ سلامة التشفير لا تثبت أن الملف تصدير كامل.</p>
      </div>}
    </section>

    <section className="space-y-3"><h3 className="font-bold">النسخ الأصلية</h3><div className="border p-5"><p>تاريخ أحدث نسخة وحجمها وحالتها: <strong>غير متحقق منها</strong></p><p className="mt-2 text-sm text-muted-foreground">المصدر المعتمد: More → Database → Manage → Backups. لا تعرض هذه الصفحة نسخًا افتراضية أو تواريخ تقديرية.</p></div></section>
    <section className="space-y-3"><h3 className="font-bold">ضوابط الاستعادة</h3><ol className="list-inside list-decimal space-y-2 text-sm leading-6 text-muted-foreground"><li>تصدير الحالة الحالية والتحقق من نسخة حديثة قابلة للاستعادة أولًا.</li><li>اختبار التصدير في مشروع منفصل، وإعادة إعداد تسجيل الدخول، والتحقق من الحسابات والأرصدة والملفات.</li><li>مراجعة المبيعات والمدفوعات بعد توقيت النسخة، والتحقق مجددًا من هوية المدير والحصول على موافقة المالك الصريحة.</li><li>الاستعادة الأصلية ترجع البيانات والبنية معًا في نفس المشروع؛ البيانات اللاحقة تضيع، وتتوقف قاعدة البيانات لبضع دقائق، وقد لا يتوافق التطبيق مع البنية المستعادة.</li></ol></section>
    <section className="space-y-3"><h3 className="font-bold">نشاط الملفات في هذه الجلسة</h3><p className="text-sm text-muted-foreground">ليس سجل تدقيق دائمًا أو سجلًا لعمليات النسخ الأصلية. حفظ سجل مركزي وإشعارات النجاح والفشل لم يُفعّلا دون اتصال مزود معتمد.</p>{activity.length ? <ul className="divide-y border">{activity.map((item, index) => <li key={`${item.time}-${index}`} className="flex flex-wrap items-center justify-between gap-2 p-3"><span className={item.success ? "text-success" : "text-destructive"}>{item.action}</span><time dir="ltr" className="text-xs text-muted-foreground">{utc(item.time)}</time></li>)}</ul> : <p className="border p-5 text-muted-foreground">لا توجد عمليات ملفات في هذه الجلسة.</p>}</section>

    <Dialog open={instructions || action === "create"} onOpenChange={(open) => { setInstructions(open); if (!open) onActionHandled?.(); }}><DialogContent dir="rtl" className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg"><DialogHeader className="text-right"><DialogTitle>إنشاء التصدير الكامل من Lovable</DialogTitle><DialogDescription>هذه إرشادات؛ فتح هذه النافذة لا يبدأ إنشاء نسخة.</DialogDescription></DialogHeader><ol className="list-inside list-decimal space-y-3 leading-7"><li>افتح More → Database → Manage → Settings.</li><li>ضمن Export project data اضغط Export data.</li><li>في بطاقة Database اختر Export ثم Start export.</li><li>بعد اكتماله نزّل الملف من الرابط المرسل بالبريد واحفظه في مكان خاص ومشفّر.</li></ol><p className="text-sm text-muted-foreground">التصدير متاح مرة كل 24 ساعة، حتى 500 GiB، ويتطلب أن يكون المشروع قيد التشغيل. ملفات Storage تحتاج تنزيلًا منفصلًا. لا تتوفر أداة للاستيراد في هذه الصفحة؛ اختبر الاستعادة في مشروع منفصل تملكه.</p><Button variant="outline" onClick={() => { setInstructions(false); onActionHandled?.(); }}>فهمت</Button></DialogContent></Dialog>
    <Dialog open={action === "restore"} onOpenChange={(open) => { if (!open) onActionHandled?.(); }}><DialogContent dir="rtl" className="max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg"><DialogHeader className="text-right"><DialogTitle>استعادة نسخة احتياطية</DialogTitle><DialogDescription>الاستعادة غير مفعّلة داخل كرتي حاليًا، ولم تُنفّذ أي عملية على بياناتك.</DialogDescription></DialogHeader><p className="text-sm leading-7">تحتاج الاستعادة إلى نسخة حديثة موثقة، واختبار في بيئة معزولة، وإعادة التحقق من هوية المدير، وموافقتك الصريحة. الاستعادة الأصلية متاحة من More → Database → Manage → Backups.</p><p className="border-r-4 border-warning bg-warning/10 p-3 text-sm leading-7">الاستعادة دائمة: تُفقد البيانات التي أُضيفت بعد النسخة، وترجع بنية قاعدة البيانات معها. يجب تصدير الحالة الحالية ومراجعة العمليات المالية الجديدة أولًا.</p><Button variant="outline" onClick={() => onActionHandled?.()}>العودة إلى مركز النسخ</Button></DialogContent></Dialog>
  </div>;
}