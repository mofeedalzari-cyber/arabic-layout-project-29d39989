$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try { & node scripts/build-android.mjs  @args; $result = $LASTEXITCODE }
finally { Pop-Location }
exit $result
