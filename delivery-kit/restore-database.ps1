$ErrorActionPreference = "Stop"
$tool = Join-Path $PSScriptRoot "migration-kit/migration_tool.py"
if (Get-Command python -ErrorAction SilentlyContinue) { & python $tool restore @args }
elseif (Get-Command py -ErrorAction SilentlyContinue) { & py -3 $tool restore @args }
else { throw "Python 3 is required" }
exit $LASTEXITCODE
