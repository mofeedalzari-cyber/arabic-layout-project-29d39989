import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { notifyCommissionEvent } from "@/lib/push.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fmtArabicDateTime } from "@/lib/format";
import { commissionRangeFor, type CommissionRange } from "@/lib/commission-periods";

export const COMMISSION_TERMS = [
  "يقتطع التطبيق عمولة بنسبة 5% (افتراضيًا) من قيمة كل عملية بيع كرت ناجحة في شبكتك، ويبقى لك 95%.",
  "تُحتسب العمولة تلقائيًا مرة واحدة لكل عملية بيع، ولا تُحتسب على العمليات الفاشلة أو الملغاة.",
  "عند استرجاع قيمة عملية بيع أو حذفها تُعكس عمولتها تلقائيًا.",
  "يحدد مدير التطبيق نسبة العمولة لكل شبكة ويمكنه إعفاء شبكتك منها، ويصلك إشعار بأي تغيير.",
  "تُسجَّل مستحقات العمولة بعملة شبكتك، وتُسدد لمدير التطبيق ويصلك إشعار بكل سداد.",
];

export function CommissionTerms() {
  return (
    <ul className="list-disc pr-5 space-y-1 text-xs leading-relaxed text-muted-foreground">
      {COMMISSION_TERMS.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

type Row = {
  network_id: string;
  network_name: string;
  currency: string;
  rate: number;
  is_exempt: boolean;
  terms_accepted_at: string | null;
  sales_count: number;
  sales_total: number;
  commission_total: number;
  owner_share: number;
  paid_total: number;
  commission_all_time: number;
  paid_all_time: number;
  due_total: number;
};

const n = (v: unknown) => Number(v ?? 0);
const money = (v: unknown, cur: string) =>
  `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n(v))} ${cur}`;

const RANGES: { v: CommissionRange; l: string }[] = [
  { v: "day", l: "اليوم" },
  { v: "week", l: "الأسبوع" },
  { v: "month", l: "الشهر" },
  { v: "year", l: "السنة" },
  { v: "all", l: "الكل" },
];

function rpcError(e: { message?: string } | null) {
  const m = e?.message ?? "";
  if (m.includes("AMOUNT_EXCEEDS_DUE")) return "المبلغ أكبر من المستحق";
  if (m.includes("INVALID_RATE")) return "النسبة يجب أن تكون بين 0 و100";
  if (m.includes("INVALID_AMOUNT")) return "أدخل مبلغًا صحيحًا";
  if (m.includes("FORBIDDEN")) return "غير مصرح";
  return "تعذر تنفيذ العملية";
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "due" }) {
  return (
    <div className={`rounded-md border p-2 min-w-0 ${tone === "due" ? "border-destructive/40 bg-destructive/5" : "bg-muted/30"}`}>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`text-sm font-bold tabular-nums truncate ${tone === "due" ? "text-destructive" : ""}`}>{value}</div>
    </div>
  );
}

export function CommissionsPanel({ mode }: { mode: "super" | "owner" }) {
  const qc = useQueryClient();
  const [range, setRange] = useState<CommissionRange>("month");
  const [report, setReport] = useState<"day" | "week" | "month" | "year">("day");
  const [editing, setEditing] = useState<Row | null>(null);
  const [paying, setPaying] = useState<Row | null>(null);
  const { from, to } = useMemo(() => commissionRangeFor(range, new Date()), [range]);

  const summary = useQuery({
    queryKey: ["commission-summary", range, from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("commission_summary", {
        ...(from ? { _from: from } : {}),
        ...(to ? { _to: to } : {}),
      });
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });
  const periodic = useQuery({
    queryKey: ["commission-report", report],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("commission_period_report", { _period: report });
      if (error) throw error;
      return (data ?? []).slice(0, 120);
    },
  });
  const settlements = useQuery({
    queryKey: ["commission-settlements"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("commission_settlements")
        .select("id,network_id,currency,amount,note,created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
  const settings = useQuery({
    enabled: mode === "owner",
    queryKey: ["commission-settings-own"],
    queryFn: async () => {
      const { data } = await supabase
        .from("network_commission_settings")
        .select("network_id,rate,is_exempt,terms_accepted_at")
        .maybeSingle();
      return data;
    },
  });

  const refresh = () => {
    for (const k of ["commission-summary", "commission-report", "commission-settlements", "commission-settings-own"])
      qc.invalidateQueries({ queryKey: [k] });
  };

  const accept = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("accept_commission_terms");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم قبول شروط العمولة");
      refresh();
    },
    onError: (e: Error) => toast.error(rpcError(e)),
  });

  const rows = summary.data ?? [];
  const totalsByCur = new Map<string, { sales: number; com: number; paid: number; due: number }>();
  for (const r of rows) {
    const t = totalsByCur.get(r.currency) ?? { sales: 0, com: 0, paid: 0, due: 0 };
    t.sales += n(r.sales_total);
    t.com += n(r.commission_total);
    t.paid += n(r.paid_total);
    t.due += n(r.due_total);
    totalsByCur.set(r.currency, t);
  }
  const names = new Map(rows.map((r) => [r.network_id, r.network_name]));

  return (
    <div className="space-y-3" dir="rtl">
      {mode === "owner" && settings.data && (
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">نسبة العمولة على شبكتك</div>
            {settings.data.is_exempt ? (
              <Badge variant="secondary">معفاة</Badge>
            ) : (
              <Badge>{n(settings.data.rate)}%</Badge>
            )}
          </div>
          <CommissionTerms />
          {settings.data.terms_accepted_at ? (
            <div className="text-xs text-muted-foreground">
              وافقت على الشروط في {fmtArabicDateTime(settings.data.terms_accepted_at)}
            </div>
          ) : (
            <Button size="sm" onClick={() => accept.mutate()} disabled={accept.isPending}>
              أوافق على شروط العمولة
            </Button>
          )}
        </Card>
      )}

      <Tabs value={range} onValueChange={(v) => setRange(v as CommissionRange)} dir="rtl">
        <TabsList className="grid grid-cols-5 w-full">
          {RANGES.map((r) => (
            <TabsTrigger key={r.v} value={r.v}>
              {r.l}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid gap-2 sm:grid-cols-2">
        {[...totalsByCur.entries()].map(([cur, t]) => (
          <Card key={cur} className="p-3 text-sm space-y-2">
            <div className="font-bold">الإجمالي بعملة {cur}</div>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="المبيعات" value={money(t.sales, cur)} />
              <Stat label="العمولات" value={money(t.com, cur)} />
              <Stat label="المسدد" value={money(t.paid, cur)} />
              <Stat label="المستحق الكلي" value={money(t.due, cur)} tone="due" />
            </div>
          </Card>
        ))}
      </div>

      {summary.isError && <div className="text-sm text-destructive">تعذر تحميل العمولات</div>}

      <div className="space-y-2">
        {rows.map((r) => (
          <Card key={r.network_id + r.currency} className="p-3 text-sm space-y-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
              <div className="min-w-0">
                <div className="font-bold truncate">{r.network_name}</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {r.is_exempt ? <Badge variant="secondary">معفاة</Badge> : <Badge>{n(r.rate)}%</Badge>}
                  {!r.terms_accepted_at && <Badge variant="outline">لم يوافق على الشروط</Badge>}
                </div>
              </div>
              {mode === "super" && (
                <div className="flex gap-1 shrink-0">
                  <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
                    النسبة
                  </Button>
                  <Button size="sm" onClick={() => setPaying(r)} disabled={n(r.due_total) <= 0}>
                    تسديد
                  </Button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <Stat label="عدد المبيعات" value={String(n(r.sales_count))} />
              <Stat label="المبيعات" value={money(r.sales_total, r.currency)} />
              <Stat label="العمولة" value={money(r.commission_total, r.currency)} />
              <Stat label="نصيب الشبكة" value={money(r.owner_share, r.currency)} />
              <Stat label="المسدد في الفترة" value={money(r.paid_total, r.currency)} />
              <Stat label="المستحق الكلي" value={money(r.due_total, r.currency)} tone="due" />
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-3 space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="font-bold">التقارير الدورية</div>
          <Tabs value={report} onValueChange={(v) => setReport(v as typeof report)} dir="rtl">
            <TabsList>
              <TabsTrigger value="day">يومي</TabsTrigger>
              <TabsTrigger value="week">أسبوعي</TabsTrigger>
              <TabsTrigger value="month">شهري</TabsTrigger>
              <TabsTrigger value="year">سنوي</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums border-collapse">
            <thead>
              <tr className="bg-muted text-muted-foreground text-right">
                <th className="p-2 font-semibold whitespace-nowrap">الفترة</th>
                {mode === "super" && <th className="p-2 font-semibold whitespace-nowrap">الشبكة</th>}
                <th className="p-2 font-semibold whitespace-nowrap">عدد المبيعات</th>
                <th className="p-2 font-semibold whitespace-nowrap">قيمة المبيعات</th>
                <th className="p-2 font-semibold whitespace-nowrap">العمولة</th>
                <th className="p-2 font-semibold whitespace-nowrap">المسدد</th>
              </tr>
            </thead>
            <tbody>
              {(periodic.data ?? []).map((p) => (
                <tr key={`${p.bucket}-${p.network_id}-${p.currency}`} className="border-t even:bg-muted/40">
                  <td className="p-2 whitespace-nowrap">{p.bucket}</td>
                  {mode === "super" && <td className="p-2 whitespace-nowrap">{p.network_name}</td>}
                  <td className="p-2 whitespace-nowrap">{n(p.sales_count)}</td>
                  <td className="p-2 whitespace-nowrap">{money(p.sales_total, p.currency)}</td>
                  <td className="p-2 whitespace-nowrap">{money(p.commission_total, p.currency)}</td>
                  <td className="p-2 whitespace-nowrap">{money(p.paid_total, p.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {periodic.data?.length === 0 && <div className="text-xs text-muted-foreground p-2">لا توجد بيانات</div>}
        </div>
      </Card>

      <Card className="p-3 space-y-2">
        <div className="font-bold">سجل التسديدات</div>
        {(settlements.data ?? []).map((s) => (
          <div key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs border-t pt-1">
            <span className="min-w-0 truncate">
              {mode === "super" ? `${names.get(s.network_id) ?? ""} · ` : ""}
              {fmtArabicDateTime(s.created_at)}
              {s.note ? ` · ${s.note}` : ""}
            </span>
            <span className="font-bold shrink-0">{money(s.amount, s.currency)}</span>
          </div>
        ))}
        {settlements.data?.length === 0 && <div className="text-xs text-muted-foreground">لا توجد تسديدات</div>}
      </Card>

      {editing && <RateDialog row={editing} onClose={() => setEditing(null)} onDone={refresh} />}
      {paying && <PayDialog row={paying} onClose={() => setPaying(null)} onDone={refresh} />}
    </div>
  );
}

function RateDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const notify = useServerFn(notifyCommissionEvent);
  const [rate, setRate] = useState(String(n(row.rate)));
  const [exempt, setExempt] = useState(row.is_exempt);
  const m = useMutation({
    mutationFn: async () => {
      const r = Number(rate);
      if (!Number.isFinite(r) || r < 0 || r > 100) throw new Error("INVALID_RATE");
      const { error } = await supabase.rpc("superadmin_set_commission", {
        _network_id: row.network_id,
        _rate: r,
        _exempt: exempt,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم حفظ العمولة");
      void notify({ data: { networkId: row.network_id, event: "rate" } }).catch(() => undefined);
      onDone();
      onClose();
    },
    onError: (e: Error) => toast.error(rpcError(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>عمولة {row.network_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>نسبة العمولة %</Label>
            <Input type="number" min={0} max={100} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div className="flex items-center justify-between">
            <Label>إعفاء الشبكة من العمولة</Label>
            <Switch checked={exempt} onCheckedChange={setExempt} />
          </div>
          <p className="text-xs text-muted-foreground">التغيير يُطبق على المبيعات الجديدة فقط.</p>
        </div>
        <DialogFooter>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            حفظ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const notify = useServerFn(notifyCommissionEvent);
  const [amount, setAmount] = useState(String(n(row.due_total)));
  const [note, setNote] = useState("");
  const m = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("superadmin_record_commission_payment", {
        _network_id: row.network_id,
        _currency: row.currency,
        _amount: Number(amount),
        _note: note,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (id) => {
      toast.success("تم تسجيل السداد");
      void notify({ data: { networkId: row.network_id, event: "settlement", settlementId: id } }).catch(
        () => undefined,
      );
      onDone();
      onClose();
    },
    onError: (e: Error) => toast.error(rpcError(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>تسديد عمولة {row.network_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-sm">المستحق: {money(row.due_total, row.currency)}</div>
          <div>
            <Label>المبلغ المسدد ({row.currency})</Label>
            <Input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label>ملاحظة</Label>
            <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            تسجيل السداد
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
