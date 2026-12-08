#!/bin/sh
# 切换对外端口为 8090（80 未备案会被运营商拦截）
set -e
cp /opt/brain-tracks/deploy/nginx-brain-tracks.conf /etc/nginx/sites-available/brain-tracks
nginx -t
systemctl reload nginx
ufw allow 8090/tcp >/dev/null
ufw status | head -16
sleep 1
curl -s -o /dev/null -w "local8090 index=%{http_code}\n" --max-time 5 http://127.0.0.1:8090/
curl -s -o /dev/null -w "local8090 manifest=%{http_code}\n" --max-time 5 http://127.0.0.1:8090/api/v1/content/manifest
curl -s -o /dev/null -w "public8090 index=%{http_code}\n" --max-time 5 http://211.101.233.9:8090/
