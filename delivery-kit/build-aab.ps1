$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try { & node scripts/build-android.mjs --release --bundle @args; $result = $LASTEXITCODE }
finally { Pop-Location }
exit $result
