#!/bin/sh
# Bu bilgisayardaki uygulamaya başka cihazlardan erişim adreslerini yazar ve her birini dener.
WEB_PORT=${WEB_PORT:-18300}
API_PORT=${API_PORT:-18380}

check() { curl -s -m 3 -o /dev/null -w "%{http_code}" "$1" 2>/dev/null | grep -q 200 && echo "çalışıyor" || echo "ulaşılamadı"; }

show() {
  [ -z "$2" ] && return
  echo "$1"
  echo "  Uygulama : http://$2:$WEB_PORT   ($(check "http://$2:$WEB_PORT/"))"
  echo "  API      : http://$2:$API_PORT/docs   ($(check "http://$2:$API_PORT/health"))"
}

# macOS: ipconfig; Linux: varsayılan rotanın kaynak adresi
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null \
  || ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' \
  || hostname -I 2>/dev/null | awk '{print $1}')
TS_IP=$(tailscale ip -4 2>/dev/null || /Applications/Tailscale.app/Contents/MacOS/Tailscale ip -4 2>/dev/null)

show "Aynı Wi-Fi / yerel ağ:" "$LAN_IP"
show "Tailscale (farklı ağdan, aynı tailnet):" "$TS_IP"
echo
echo "Expo Go ile telefonda: cd mobile && EXPO_PUBLIC_API_URL=http://$LAN_IP:$API_PORT npx expo start"
