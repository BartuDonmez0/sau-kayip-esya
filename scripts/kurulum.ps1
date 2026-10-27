# Tek komut kurulum (Windows PowerShell): .env yoksa güvenli değerlerle üretir, Docker'da ayağa kaldırır,
# telefondan açılacak adresleri yazar. Çalıştırma:  powershell -ExecutionPolicy Bypass -File scripts\kurulum.ps1
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host "Docker bulunamadı. Docker Desktop'ı kur ve aç."; exit 1 }
docker info *> $null; if ($LASTEXITCODE -ne 0) { Write-Host "Docker çalışmıyor. Docker Desktop'ı aç ve tekrar dene."; exit 1 }

function Rand($n) { -join ((1..$n) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) }) }

if (-not (Test-Path .env)) {
  (Get-Content .env.example) `
    -replace '^POSTGRES_PASSWORD=.*', "POSTGRES_PASSWORD=$(Rand 16)" `
    -replace '^JWT_SECRET=.*', "JWT_SECRET=$(Rand 32)" `
    -replace '^WEBHOOK_SECRET=.*', "WEBHOOK_SECRET=$(Rand 24)" | Set-Content -Encoding utf8 .env
  Write-Host ".env oluşturuldu (parolalar rastgele)."
} else { Write-Host ".env zaten var, olduğu gibi kullanılıyor." }

Write-Host "Docker imajları derleniyor ve başlatılıyor (ilk sefer birkaç dakika sürer)..."
docker compose up -d --build --wait --wait-timeout 900
if ($LASTEXITCODE -ne 0) { exit 1 }

$ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' }
Write-Host ""
foreach ($ip in $ips) {
  Write-Host ("{0,-28} Uygulama: http://{1}:18300   API: http://{1}:18380/docs" -f $ip.InterfaceAlias, $ip.IPAddress)
}
Write-Host ""
Write-Host "Telefonda: aynı Wi-Fi'a bağlan, Wi-Fi satırındaki 'Uygulama' adresini tarayıcıda aç."
Write-Host "Windows Güvenlik Duvarı sorarsa Docker için 'Özel ağlar'a izin ver."
Write-Host "Demo hesapları (şifre Demo12345): ayse.kaya@ogr.sakarya.edu.tr, bulan@ogr.sakarya.edu.tr"
