param([string]$Project)

if (-not $Project) {
  Write-Error "Usage : install_antigravity.ps1 -Project <chemin-du-projet>"
  exit 1
}

$source = Split-Path -Parent $PSScriptRoot
$agents = Join-Path $Project ".agents"
New-Item -ItemType Directory -Path $agents -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $source "AGENTS.md") -Destination (Join-Path $Project "AGENTS.md") -Force
Copy-Item -LiteralPath (Join-Path $source ".agents\rules") -Destination (Join-Path $agents "rules") -Recurse -Force
Copy-Item -LiteralPath (Join-Path $source ".agents\skills") -Destination (Join-Path $agents "skills") -Recurse -Force
Copy-Item -LiteralPath (Join-Path $source ".agents\agents") -Destination (Join-Path $agents "agents") -Recurse -Force
Copy-Item -LiteralPath (Join-Path $source "RITES.md") -Destination (Join-Path $Project "RITES.md") -Force
Write-Output "Antigravity installe dans $Project"
