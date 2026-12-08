import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeText } from "@/lib/sanitize";
import { useAuth } from "@/lib/auth-context";
import { signInWithPhoneOrUsername } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Bike, Share2, User as UserIcon } from "lucide-react";
import {
  APP_NAME,
  SITE_URL,
  phoneSchema,
  passwordSchema,
  AuthShell,
  AuthCard,
  BrandHeader,
  SoftInput,
  PasswordInput,
  TypeCard,
  TypeRow,
  AuthFooter,
  AuthCopyright,
} from "@/components/auth/auth-parts";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => ({
    meta: [
      { name: "twitter:card", content: "summary" },
      { title: "تسجيل الدخول — كرتي لإدارة كروت الإنترنت" },
      {
        name: "description",
        content:
          "سجّل الدخول إلى كرتي برقم الهاتف وكلمة المرور لإدارة شبكات الإنترنت والباقات والكروت ومتابعة مبيعات المناديب.",
      },
      { property: "og:title", content: "تسجيل الدخول — كرتي لإدارة كروت الإنترنت" },
      {
        property: "og:description",
        content: "دخول المديرين والمناديب إلى منصة كرتي لإدارة وبيع كروت الإنترنت.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/auth` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/auth` }],
  }),
});

type AccountType = "agent" | "network";

const REMEMBER_KEY = "kary.login.remember";

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [accountType, setAccountType] = useState<AccountType>("agent");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [loginPhone, setLoginPhone] = useState("");
  const [loginP, setLoginP] = useState("");
  const [remember, setRemember] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotPhone, setForgotPhone] = useState("");
  const [forgotNote, setForgotNote] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/app" });
  }, [loading, user, navigate]);

  // تذكر المعرّف ونوع الحساب فقط؛ لا نخزن كلمات المرور.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(REMEMBER_KEY);
      if (!raw) return;
      // إزالة القيمة القديمة أولاً، حتى إذا تعذر تحليلها أو حفظ البديل.
      localStorage.removeItem(REMEMBER_KEY);
      const saved = JSON.parse(raw) as {
        phone?: unknown;
        accountType?: unknown;
      } | null;
      if (!saved || typeof saved !== "object") return;
      const phone = typeof saved.phone === "string" ? saved.phone : "";
      const type = saved.accountType === "agent" || saved.accountType === "network"
        ? saved.accountType
        : "agent";
      if (phone) {
        setLoginPhone(phone);
        setAccountType(type);
        setRemember(true);
        localStorage.setItem(REMEMBER_KEY, JSON.stringify({ phone, accountType: type }));
      }
    } catch {
      /* Storage unavailable or invalid; do not prevent login. */
    }
  }, []);

  function persistIdentifier() {
    try {
      if (remember) {
        localStorage.setItem(
          REMEMBER_KEY,
          JSON.stringify({ phone: loginPhone, accountType }),
        );
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
    } catch {
      /* ignore */
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const identifier = sanitizeText(loginPhone, 40);
    const p = passwordSchema.safeParse(loginP);
    if (!identifier) return toast.error("أدخل رقم الجوال");
    if (!p.success) return toast.error(p.error.issues[0].message);

    setBusy(true);
    try {
      const res = await signInWithPhoneOrUsername({
        data: { identifier, password: p.data, accountType },
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: res.access_token,
        refresh_token: res.refresh_token,
      });
      if (sessionErr) {
        toast.error("تعذر بدء الجلسة، أعد المحاولة");
        return;
      }

      persistIdentifier();
      toast.success("تم تسجيل الدخول");
      navigate({ to: "/app" });
    } catch (error) {
      // Never surface raw system/DB errors to the user.
      console.error("[auth] login failed", error);
      toast.error("تعذر تسجيل الدخول، تحقق من الاتصال ثم أعد المحاولة");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    const ph = phoneSchema.safeParse(forgotPhone);
    if (!ph.success) return toast.error(ph.error.issues[0].message);
    setForgotBusy(true);
    const { error } = await (supabase.rpc as any)("submit_password_reset_request", {
      _phone: ph.data,
      _note: forgotNote.trim() || null,
    });
    setForgotBusy(false);
    if (error) return toast.error(error.message ?? "تعذر إرسال الطلب");
    toast.success("تم إرسال طلب استعادة كلمة المرور. سيتواصل معك مدير التطبيق قريبًا.");
    setForgotOpen(false);
    setForgotPhone("");
    setForgotNote("");
  }

  // لا نُظهر نموذج الدخول قبل التأكد من عدم وجود جلسة محفوظة على الجهاز
  if (loading || user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4" dir="rtl">
        <p className="text-sm text-muted-foreground">جارٍ التحقق من تسجيل الدخول…</p>
      </div>
    );
  }

  return (
    <AuthShell>
      <AuthCard>
        <div className="flex-1 flex flex-col justify-center">
          <BrandHeader />

          <h2 className="text-center text-[22px] sm:text-2xl font-bold text-gray-900 mb-5">
            قم بتسجيل الدخول.
          </h2>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <TypeCard
                active={accountType === "agent"}
                onClick={() => setAccountType("agent")}
                icon={<Bike className="h-6 w-6" />}
                label={
                  <>
                    مندوب
                    <br />
                    توزيع
                  </>
                }
              />
              <TypeCard
                active={accountType === "network"}
                onClick={() => setAccountType("network")}
                icon={<Share2 className="h-6 w-6" />}
                label={
                  <>
                    وكيل / مدير
                    <br />
                    شبكة
                  </>
                }
              />
            </div>

            <SoftInput
              value={loginPhone}
              onChange={(e) => setLoginPhone(e.target.value)}
              placeholder="رقم الجوال"
              inputMode="tel"
              autoComplete="tel"
            />

            <PasswordInput
              value={loginP}
              onChange={setLoginP}
              placeholder="كلمة المرور"
              autoComplete="current-password"
            />

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setRemember(on);
                    if (!on) {
                      try {
                        localStorage.removeItem(REMEMBER_KEY);
                      } catch {
                        /* ignore */
                      }
                    }
                  }}
                  className="h-4 w-4 accent-[#12a05f]"
                />
                تذكر رقم الجوال
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgotPhone(loginPhone);
                  setForgotOpen(true);
                }}
                className="text-[#0f766e] text-sm font-bold"
              >
                هل نسيت كلمة المرور؟
              </button>
            </div>

            <Button
              type="submit"
              disabled={busy}
              className="w-full h-14 rounded-2xl bg-[#12a05f] hover:bg-[#0e8b52] active:scale-[0.99] text-white text-lg font-bold shadow-none transition"
            >
              {busy ? "…" : "تسجيل الدخول"}
            </Button>

            <p className="text-center text-sm text-gray-800">
              لا تملك حساب ؟{" "}
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="text-[#0f766e] font-bold underline underline-offset-4"
              >
                انقر هنا لإنشاء حساب
              </button>
            </p>
          </form>
        </div>

        <AuthFooter />
        <AuthCopyright />
      </AuthCard>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-[28px] p-6 max-w-md mx-auto" dir="rtl">
          <SheetHeader className="mb-4">
            <SheetTitle className="text-center text-2xl font-bold">اختر نوع الحساب</SheetTitle>
          </SheetHeader>
          <div className="space-y-3">
            <TypeRow
              icon={<UserIcon className="h-6 w-6 text-white" />}
              iconBg="bg-teal-700"
              title="مندوب توزيع"
              desc="بيع الكروت والتوزيع الميداني"
              onClick={() => {
                setSheetOpen(false);
                navigate({ to: "/register-agent" });
              }}
            />
            <TypeRow
              icon={<UserIcon className="h-6 w-6 text-white" />}
              iconBg="bg-[#22a06b]"
              title="وكيل / مدير شبكة"
              desc="إدارة الشبكة ومتابعة مبيعات المناديب"
              onClick={() => {
                setSheetOpen(false);
                navigate({ to: "/register-network" });
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>استعادة كلمة المرور</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleForgot} className="space-y-3">
            <p className="text-sm text-gray-600">
              أدخل رقم جوالك المسجّل وسيتواصل معك مدير التطبيق لإعادة تعيين كلمة المرور.
            </p>
            <SoftInput
              value={forgotPhone}
              onChange={(e) => setForgotPhone(e.target.value)}
              placeholder="رقم الجوال"
              inputMode="tel"
            />
            <textarea
              dir="rtl"
              value={forgotNote}
              onChange={(e) => setForgotNote(e.target.value)}
              placeholder="ملاحظة (اختياري): اسمك أو اسم شبكتك"
              rows={3}
              className="w-full rounded-2xl bg-gray-100 border-0 text-right text-base placeholder:text-gray-500 focus-visible:ring-2 focus-visible:ring-teal-600 px-4 py-3"
            />
            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                إلغاء
              </Button>
              <Button
                type="submit"
                disabled={forgotBusy}
                className="bg-[#22a06b] hover:bg-[#1c8a5b] text-white"
              >
                {forgotBusy ? "…" : "إرسال الطلب"}
              </Button>
            </DialogFooter>
          </form>
          <p className="text-xs text-gray-500 text-center">
            أو تواصل مباشرة عبر واتساب:{" "}
            <a
              href="https://wa.me/967778492884"
              target="_blank"
              rel="noreferrer"
              className="text-teal-700 font-semibold"
            >
              778492884
            </a>
          </p>
        </DialogContent>
      </Dialog>
    </AuthShell>
  );
}
