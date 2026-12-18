#!/usr/bin/env bash
# Установка/обновление сервера морского боя. Другие сервисы не трогает; Caddy перезагружается только после проверки конфига.
set -euo pipefail
NAME=sea-battle; PORT=8110; APP=/opt/$NAME; HOST=sea.31-77-70-84.sslip.io; SRC=$(cd "$(dirname "$0")" && pwd)
if ss -ltnp | grep -q ":$PORT " && ! systemctl is-active -q $NAME; then echo "!! Порт $PORT занят"; exit 1; fi
id $NAME >/dev/null 2>&1 || useradd --system --home $APP --shell /usr/sbin/nologin $NAME
mkdir -p $APP
[ -f $APP/sea_server.py ] && cp $APP/sea_server.py $APP/sea_server.py.bak-$(date +%Y%m%d-%H%M%S)
cp $SRC/../sea_server.py $APP/
[ -d $APP/venv ] || python3 -m venv $APP/venv
$APP/venv/bin/pip install -q "aiohttp>=3.9,<4"
chown -R $NAME:$NAME $APP
sudo -u $NAME $APP/venv/bin/python -c "import sys; sys.path.insert(0,'$APP'); import sea_server" 
cp $SRC/$NAME.service /etc/systemd/system/$NAME.service
systemctl daemon-reload
systemctl enable -q $NAME
systemctl restart $NAME
CF=/etc/caddy/Caddyfile
if ! grep -q "$HOST" $CF; then
  BAK="$CF.bak-$(date +%Y%m%d-%H%M%S)"; cp $CF "$BAK"
  printf '\n# морской бой 18+ (WebSocket-комнаты)\n%s {\n\treverse_proxy 127.0.0.1:%s\n}\n' "$HOST" "$PORT" >> $CF
  if caddy validate --config $CF --adapter caddyfile >/dev/null 2>&1; then systemctl reload caddy; echo "Caddy: добавлен $HOST"
  else echo "!! Caddy не прошёл проверку — вернул старый конфиг"; cp "$BAK" $CF; exit 1; fi
fi
sleep 8
systemctl is-active $NAME
curl -s 127.0.0.1:$PORT/health; echo
echo ГОТОВО
