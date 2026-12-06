@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Build Karti Android APK
where node >nul 2>nul
if errorlevel 1 (
  echo ثبّت Node.js 22 أو أحدث.
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 exit /b 1
echo تثبيت الحزم المقفلة دون حذف مجلد Android...
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build:apk
if errorlevel 1 goto failed
echo اكتمل البناء: release-output/Karti-debug.apk
exit /b 0
:failed
echo فشل البناء؛ راجع الرسالة أعلاه.
exit /b 1