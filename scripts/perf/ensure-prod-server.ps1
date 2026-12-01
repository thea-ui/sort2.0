# Ensures the SORTv2 production API (Funnel target) is healthy on port 5001.
# Used by the "SORTv2 Production API (5001)" Scheduled Task as a watchdog:
# - exits immediately when /health is already OK;
# - clears a wedged SORTv2 node process still holding 5001;
# - otherwise boots the built server through scripts/perf/boot-server.mjs.
$ErrorActionPreference = 'Stop'

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$healthUrl = 'http://127.0.0.1:5001/health'
$port = 5001

function Test-Health {
  try {
    $res = Invoke-WebRequest -Uri $healthUrl -TimeoutSec 3 -UseBasicParsing
    return $res.StatusCode -eq 200
  } catch {
    return $false
  }
}

if (Test-Health) { exit 0 }

for ($i = 0; $i -lt 2; $i++) {
  Start-Sleep -Seconds 3
  if (Test-Health) { exit 0 }
}

$owners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique

foreach ($ownerPid in $owners) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerPid" -ErrorAction SilentlyContinue
  if (-not $proc) { continue }
  $isSortServer = $proc.Name -eq 'node.exe' -and $proc.CommandLine -match 'Sortv2[\\/]server[\\/](dist[\\/]index\.js|src[\\/]index\.ts)'
  if ($isSortServer) {
    Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
  }
}

Start-Sleep -Seconds 2

$env:NODE_ENV = 'production'
$env:PORT = "$port"
$env:SERVE_FRONTEND = 'true'
$env:RUN_SCHEDULERS = 'false'

$logDir = Join-Path $env:TEMP 'sort-logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$log = Join-Path $logDir 'ensure-prod.log'
"[$(Get-Date -Format o)] Production API down on :$port - starting" | Add-Content -Path $log

Push-Location $repoRoot
try {
  & node (Join-Path $repoRoot 'scripts\perf\boot-server.mjs') *>> $log
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
