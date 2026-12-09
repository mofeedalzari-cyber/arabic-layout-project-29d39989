# التثبيت والتشغيل
المتطلبات: Node.js >=22، Bun، Python >=3.10. استيراد القاعدة يحتاج أدوات PostgreSQL 17 (psql وpg_restore). أندرويد يحتاج JDK 21 وAndroid SDK Platform 36.
## Linux
```sh
chmod +x *.sh
./install.sh
cp .env.example .env
bun run dev
```
## Windows PowerShell
```powershell
./install.ps1
Copy-Item .env.example .env
bun run dev
```
املأ .env محليًا ببيانات الوجهة الجديدة، لا بيانات الإنتاج. سكربت التثبيت لا يستورد قاعدة ولا ينشئ حسابات ولا يكتب أسرارًا. يثبت الاعتماديات باستخدام bun install --frozen-lockfile.
## بناء الموقع محليًا بعد ضبط البيئة
```sh
bun run build
bun run start
```
هذا أمر للمشغّل بعد التسليم، لا دليل على أن البناء أُنجز أثناء إعداد الحزمة. افحص أي إنذارات عن الإصدار قبل النشر.
