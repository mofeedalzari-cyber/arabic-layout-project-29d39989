export type CommissionRange = "day" | "week" | "month" | "year" | "all";

const OFFSET_MS = 3 * 60 * 60 * 1000; // توقيت الرياض/صنعاء (UTC+3)، مطابق لتقارير الخادم

/** حدود الفترة الحالية كنطاق UTC [from, to) بتوقيت UTC+3؛ الأسبوع يبدأ يوم الاثنين كما في الخادم */
export function commissionRangeFor(range: CommissionRange, now: Date): { from?: string; to?: string } {
  if (range === "all") return {};
  const local = new Date(now.getTime() + OFFSET_MS);
  const y = local.getUTCFullYear();
  let m = local.getUTCMonth();
  let d = local.getUTCDate();
  if (range === "week") d -= (local.getUTCDay() + 6) % 7;
  if (range === "month") d = 1;
  if (range === "year") {
    m = 0;
    d = 1;
  }
  const start = Date.UTC(y, m, d) - OFFSET_MS;
  const endLocal = new Date(start + OFFSET_MS);
  if (range === "day") endLocal.setUTCDate(endLocal.getUTCDate() + 1);
  if (range === "week") endLocal.setUTCDate(endLocal.getUTCDate() + 7);
  if (range === "month") endLocal.setUTCMonth(endLocal.getUTCMonth() + 1);
  if (range === "year") endLocal.setUTCFullYear(endLocal.getUTCFullYear() + 1);
  return { from: new Date(start).toISOString(), to: new Date(endLocal.getTime() - OFFSET_MS).toISOString() };
}
