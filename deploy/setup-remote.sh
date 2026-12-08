#!/bin/sh
# 一键部署：脑力双轨（Ubuntu 24.04）
set -e

APP=/opt/brain-tracks
NODE=/usr/local/node24/bin/node

echo "== 1. 系统用户与目录 =="
if ! id braintracks >/dev/null 2>&1; then
  useradd -r -s /usr/sbin/nologin -d "$APP" braintracks
  echo "created user braintracks"
fi
mkdir -p "$APP"/{data,content,server,web,logs}

echo "== 2. 解包 =="
if [ ! -f /tmp/bt-deploy.tar.gz ]; then echo "缺少 /tmp/bt-deploy.tar.gz"; exit 1; fi
tar -xzf /tmp/bt-deploy.tar.gz -C "$APP"
ls "$APP"

echo "== 3. 生成运行配置 =="
if [ ! -f "$APP/.env" ]; then
  PASS=$(openssl rand -hex 8)
  SECRET=$(openssl rand -hex 24)
  cat > "$APP/.env" <<EOF
BT_PORT=3210
BT_HOST=127.0.0.1
BT_ROOT=$APP
BT_DATA=$APP/data
BT_CONTENT=$APP/content
BT_WEB=$APP/web
BT_ADMIN_PASSWORD=$PASS
BT_SECRET=$SECRET
NODE_ENV=production
EOF
  chmod 600 "$APP/.env"
  echo "ADMIN_PASSWORD=$PASS"
else
  echo "复用已有 .env"
  grep ADMIN_PASSWORD "$APP/.env"
fi

chown -R braintracks:braintracks "$APP"
chmod -R a+rX "$APP/web"
chmod 600 "$APP/.env"

echo "== 4. systemd =="
cp "$APP/deploy/brain-tracks.service" /etc/systemd/system/brain-tracks.service
systemctl daemon-reload
systemctl enable brain-tracks.service
systemctl restart brain-tracks.service
sleep 2
systemctl is-active brain-tracks.service || (journalctl -u brain-tracks -n 30 --no-pager; exit 1)

echo "== 5. 本机接口自检 =="
curl -s --max-time 5 http://127.0.0.1:3210/api/health; echo
curl -s --max-time 5 http://127.0.0.1:3210/api/v1/content/manifest | head -c 200; echo

echo "== 6. Nginx =="
if ! command -v nginx >/dev/null 2>&1; then
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx >/dev/null
  echo "nginx installed: $(nginx -v 2>&1)"
fi
cp "$APP/deploy/nginx-brain-tracks.conf" /etc/nginx/sites-available/brain-tracks
ln -sf /etc/nginx/sites-available/brain-tracks /etc/nginx/sites-enabled/brain-tracks
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx >/dev/null 2>&1 || true
systemctl restart nginx

echo "== 7. 防火墙 =="
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw status | head -12

echo "== 8. 公网入口自检 =="
sleep 1
curl -s -o /dev/null -w "index=%{http_code}\n" --max-time 5 http://127.0.0.1/
curl -s -o /dev/null -w "manifest=%{http_code}\n" --max-time 5 http://127.0.0.1/api/v1/content/manifest
curl -s -o /dev/null -w "admin=%{http_code}\n" --max-time 5 http://127.0.0.1/admin
curl -s -o /dev/null -w "pack=%{http_code}\n" --max-time 5 http://127.0.0.1/content/pfc-core.json

echo "== 部署完成 =="
