$ErrorActionPreference = 'Stop'
if (Get-Command python -ErrorAction SilentlyContinue) { & python "$PSScriptRoot/migration_tool.py" restore @args }
elseif (Get-Command py -ErrorAction SilentlyContinue) { & py -3 "$PSScriptRoot/migration_tool.py" restore @args }
else { throw 'Python 3 is required.' }
exit $LASTEXITCODE
