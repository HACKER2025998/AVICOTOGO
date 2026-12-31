# AVICOTOGO sous Windows : double-clic sur start.bat, ou .\start.ps1 [start|stop|logs|comptes]
param([string]$Action = "start")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Demarrez Docker Desktop puis relancez." -ForegroundColor Red; exit 1 }
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
$path = Join-Path $PSScriptRoot ".env"
function Get-Val($k) { $m = Select-String -Path $path -Pattern "^$k=(.*)$" | Select-Object -Last 1; if ($m) { $m.Matches[0].Groups[1].Value.Trim() } else { "" } }
function New-Secret($n) {
  $chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $out = ""; $b = New-Object byte[] 1
  while ($out.Length -lt $n) { $rng.GetBytes($b); if ($b[0] -lt 248) { $out += $chars[$b[0] % 62] } }
  $out
}
foreach ($k in "DB_PASSWORD","APP_SECRET","MEDIA_KEY","DEMO_PASSWORD") {
  if (-not (Get-Val $k)) {
    $n = if ($k -eq "DEMO_PASSWORD") { 12 } else { 48 }
    $text = [IO.File]::ReadAllText($path) -replace "(?m)^$k=[^\r\n]*", "$k=$(New-Secret $n)"
    [IO.File]::WriteAllText($path, $text)
  }
}
function Show-Accounts {
  if ((Get-Val "DEMO") -ne "true") { return }
  Write-Host "  Mot de passe de demo de l'equipe : $(Get-Val 'DEMO_PASSWORD')"
  Write-Host "  admin@  dg@  agronome@  comptable@  livreur@  stagiaire@   + demo.avicotogo"
  Write-Host "  Client : client@demo.avicotogo (sans mot de passe, code affiche a l'ecran)"
}
switch ($Action) {
  "stop" { docker compose down --remove-orphans }
  "logs" { docker compose logs -f --tail=100 }
  "comptes" { Show-Accounts }
  default {
    docker compose up -d --build --wait --remove-orphans
    if ($LASTEXITCODE -ne 0) { Write-Host "Le demarrage a echoue. Details : .\start.ps1 logs" -ForegroundColor Red; exit 1 }
    $port = Get-Val "WEB_PORT"; if (-not $port) { $port = "3000" }
    Write-Host "AVICOTOGO est pret : http://localhost:$port   (espace equipe : /equipe)" -ForegroundColor Green
    Show-Accounts
    Start-Process "http://localhost:$port"
  }
}
