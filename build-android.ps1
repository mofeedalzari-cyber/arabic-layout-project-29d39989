#Requires -Version 5.1
<#
.SYNOPSIS
    بناء مشروع Android APK تلقائيًا باستخدام Capacitor.
.DESCRIPTION
    يقوم هذا السكربت بـ:
    - npm ci
    - npm run build:apk
    - الحفاظ على مجلد android وإعدادات التوقيع والإصدار
    - إنتاج release-output/Karti-debug.apk
.NOTES
    يجب تشغيل هذا السكربت من داخل مجلد المشروع الجذر.
#>

$ErrorActionPreference = "Stop"

function Write-Step {
    param([string]$Message)
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host $Message -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
}

function Invoke-CommandWithCheck {
    param(
        [string]$Command,
        [string]$Arguments = ""
    )
    Write-Host ">>> $Command $Arguments" -ForegroundColor Yellow
    $process = Start-Process -FilePath $Command -ArgumentList $Arguments -Wait -PassThru -NoNewWindow
    if ($process.ExitCode -ne 0) {
        throw "فشل تنفيذ: $Command $Arguments (رمز الخروج: $($process.ExitCode))"
    }
}

# التحقق من وجود Node.js و npm
Write-Step "التحقق من المتطلبات"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js غير مثبت. يُرجى تثبيت Node.js 22+ من https://nodejs.org"
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "npm غير مثبت. يُرجى تثبيت Node.js 22+"
}

Write-Host "Node: $(node -v)" -ForegroundColor Green
Write-Host "npm: v$(npm -v)" -ForegroundColor Green

Set-Location $PSScriptRoot
Write-Step "1/2 - تثبيت الحزم المقفلة (npm ci)"
Invoke-CommandWithCheck -Command "npm" -Arguments "ci --no-audit --no-fund"
Write-Step "2/2 - بناء APK مع الحفاظ على إعدادات Android"
Invoke-CommandWithCheck -Command "npm" -Arguments "run build:apk"

Write-Step "اكتمل البناء بنجاح"
Write-Host "ملف APK: release-output/Karti-debug.apk" -ForegroundColor Green
Write-Host "يمكنك الآن فتح المشروع في Android Studio بتشغيل:" -ForegroundColor Green
Write-Host "    npx cap open android" -ForegroundColor White

# سؤال المستخدم إذا أراد فتح Android Studio تلقائيًا
$openStudio = Read-Host "هل تريد فتح Android Studio الآن؟ (y/n)"
if ($openStudio -match "^[yY]") {
    Invoke-CommandWithCheck -Command "npx" -Arguments "cap open android"
}
