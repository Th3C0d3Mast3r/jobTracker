# JobTracker (Docker) launcher for Windows PowerShell.
#   .\jobtracker.ps1            ask about settings, then build and start everything
#   .\jobtracker.ps1 config     change settings only
#   .\jobtracker.ps1 down | logs [service] | status | psql | backup | reset | help
param([string]$Command = "up", [Parameter(ValueFromRemainingArguments = $true)][string[]]$Rest)
$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Test-Docker {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host "Docker isn't installed. Get Docker Desktop first: https://docs.docker.com/get-docker/"; exit 1 }
  docker compose version *> $null; if ($LASTEXITCODE -ne 0) { Write-Host "This needs Docker Compose v2 (the 'docker compose' command)."; exit 1 }
  docker info *> $null; if ($LASTEXITCODE -ne 0) { Write-Host "Docker is installed but not running. Start Docker Desktop and try again."; exit 1 }
}
function Get-DbExists { docker volume inspect jobtracker_pgdata *> $null; if ($LASTEXITCODE -eq 0) { "1" } else { "0" } }
function Get-WebPort {
  if (Test-Path .env) { $m = Select-String -Path .env -Pattern '^WEB_PORT=(\d+)' | Select-Object -Last 1; if ($m) { return $m.Matches[0].Groups[1].Value } }
  "3000"
}
# The wizard is a POSIX shell script; on Windows it runs in a tiny Alpine container (the compose "setup" service).
function Invoke-Wizard { docker compose run --rm -e JOBTRACKER_DB_EXISTS=$(Get-DbExists) setup; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }

switch ($Command) {
  { $_ -in "up", "start" } {
    Test-Docker
    Invoke-Wizard
    Write-Host "Building and starting (the first build takes a few minutes)..."
    docker compose up -d --build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $url = "http://localhost:$(Get-WebPort)"
    Write-Host -NoNewline "Waiting for $url "
    for ($i = 0; $i -lt 90; $i++) {
      try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "$url/api/runtime" | Out-Null; Write-Host ""; Write-Host "JobTracker is running at $url  (stop it with .\jobtracker.ps1 down)"; exit 0 } catch { }
      Write-Host -NoNewline "."; Start-Sleep -Seconds 2
    }
    Write-Host ""; Write-Host "Still starting. Check progress with .\jobtracker.ps1 logs, then open $url"
  }
  { $_ -in "config", "setup" } { Test-Docker; Invoke-Wizard; Write-Host "Apply the new settings with .\jobtracker.ps1 up" }
  { $_ -in "down", "stop" }    { Test-Docker; docker compose down }
  "logs"                       { Test-Docker; docker compose logs -f --tail=100 @Rest }
  { $_ -in "status", "ps" }    { Test-Docker; docker compose ps }
  "psql"                       { Test-Docker; docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' }
  "backup" {
    Test-Docker
    $f = "jobtracker-backup-$(Get-Date -Format 'yyyyMMdd-HHmmss').sql"
    docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | Out-File -Encoding utf8 $f
    Write-Host "Database saved to $f"
  }
  "reset" {
    Test-Docker
    $answer = Read-Host "This deletes the database and every account and application in it. Type DELETE to continue"
    if ($answer -ne "DELETE") { Write-Host "Cancelled."; exit 1 }
    docker compose down -v
    Write-Host "Removed. Run .\jobtracker.ps1 to start fresh."
  }
  { $_ -in "help", "-h", "--help" } { Get-Content $PSCommandPath -TotalCount 4 | ForEach-Object { $_ -replace '^# ?', '' } }
  default { Write-Host "Unknown command: $Command  (try .\jobtracker.ps1 help)"; exit 1 }
}
