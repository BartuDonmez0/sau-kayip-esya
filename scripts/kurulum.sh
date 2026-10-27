#!/bin/sh
# Tek komut kurulum (macOS / Linux): .env yoksa güvenli değerlerle üretir, Docker'da ayağa kaldırır,
# telefondan açılacak adresleri yazar. Tekrar çalıştırmak güvenli: var olan .env ve veriye dokunmaz.
set -e
cd "$(dirname "$0")/.."

command -v docker >/dev/null 2>&1 || { echo "Docker bulunamadı. Docker Desktop'ı kur ve aç: https://www.docker.com/products/docker-desktop/"; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker çalışmıyor. Docker Desktop'ı aç ve tekrar dene."; exit 1; }

rand() { openssl rand -hex "$1" 2>/dev/null || python3 -c "import secrets; print(secrets.token_hex($1))"; }

if [ ! -f .env ]; then
  sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(rand 16)/" \
      -e "s/^JWT_SECRET=.*/JWT_SECRET=$(rand 32)/" \
      -e "s/^WEBHOOK_SECRET=.*/WEBHOOK_SECRET=$(rand 24)/" \
      .env.example > .env
  echo ".env oluşturuldu (parolalar rastgele). DeepSeek anahtarı istersen .env içindeki DEEPSEEK_API_KEY'e yaz."
else
  echo ".env zaten var, olduğu gibi kullanılıyor."
fi

echo "Docker imajları derleniyor ve başlatılıyor (ilk sefer birkaç dakika sürer)..."
docker compose up -d --build --wait --wait-timeout 900

echo
./scripts/adresler.sh
echo
echo "Telefonda: aynı Wi-Fi'a bağlan, yukarıdaki 'Uygulama' adresini tarayıcıda aç."
echo "Demo hesapları (şifre Demo12345): ayse.kaya@ogr.sakarya.edu.tr, bulan@ogr.sakarya.edu.tr"
