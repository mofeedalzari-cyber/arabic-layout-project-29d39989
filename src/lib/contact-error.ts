export function contactErrorMessage(error: unknown): string {
  const message = error instanceof Error
    ? error.message
    : typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : "";
  if (/AndroidManifest|READ_CONTACTS|WRITE_CONTACTS/i.test(message)) {
    return "نسخة التطبيق المثبتة تفتقد صلاحيات جهات الاتصال؛ يلزم بناء وتثبيت APK محدث، ويمكنك إدخال الاسم والرقم يدوياً الآن.";
  }
  return "تعذر الوصول إلى جهات الاتصال؛ تحقق من السماح للتطبيق بالوصول إليها من إعدادات الهاتف أو أدخل البيانات يدوياً.";
}