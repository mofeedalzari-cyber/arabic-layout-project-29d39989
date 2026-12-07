// Maps the login_attempt database verdict to the message shown on the sign-in screen.
export const INVALID_CREDENTIALS = "رقم الجوال أو كلمة المرور غير صحيحة";
export const UNAVAILABLE = "خدمة تسجيل الدخول غير متاحة مؤقتًا، أعد المحاولة";

export type LoginVerdictResult =
  | { ok: true; email: string }
  | { ok: false; error: string };

export function interpretLoginVerdict(
  verdict: unknown,
  accountType: "agent" | "admin",
): LoginVerdictResult {
  if (!verdict || typeof verdict !== "object") return { ok: false, error: UNAVAILABLE };
  const v = verdict as { status?: unknown; email?: unknown; retry_after?: unknown };
  switch (v.status) {
    case "ok":
      return typeof v.email === "string" && v.email
        ? { ok: true, email: v.email }
        : { ok: false, error: UNAVAILABLE };
    case "locked": {
      const secs = typeof v.retry_after === "number" && v.retry_after > 0 ? v.retry_after : 900;
      return {
        ok: false,
        error: `تم إيقاف المحاولات مؤقتًا بسبب محاولات دخول خاطئة. أعد المحاولة بعد ${Math.ceil(secs / 60)} دقيقة`,
      };
    }
    case "wrong_role":
      return {
        ok: false,
        error:
          accountType === "agent"
            ? "هذا الحساب ليس حساب مندوب توزيع، اختر «وكيل / مدير شبكة»"
            : "هذا الحساب ليس حساب مدير شبكة، اختر «مندوب توزيع»",
      };
    case "invalid":
      return { ok: false, error: INVALID_CREDENTIALS };
    default:
      return { ok: false, error: UNAVAILABLE };
  }
}
