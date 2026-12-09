$ErrorActionPreference = "Stop"
if (-not (Get-Command bun -ErrorAction SilentlyContinue)) { throw "Install Bun first" }
& node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(2)'
if ($LASTEXITCODE -ne 0) { throw "Node 22 or newer required" }
if (Get-Command python -ErrorAction SilentlyContinue) { & python -c 'import sys; assert sys.version_info >= (3,10)' }
elseif (Get-Command py -ErrorAction SilentlyContinue) { & py -3 -c 'import sys; assert sys.version_info >= (3,10)' }
else { throw "Python 3.10 or newer required" }
if ($LASTEXITCODE -ne 0) { throw "Python 3.10 or newer required" }
Push-Location $PSScriptRoot
try { & bun install --frozen-lockfile; if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed" } }
finally { Pop-Location }
