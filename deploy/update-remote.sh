#!/bin/sh
# 更新线上代码与内容（不动数据库）
set -e
APP=/opt/brain-tracks
echo "== 解包 =="
tar -xzf /tmp/bt-deploy.tar.gz -C "$APP"
echo "== 权限 =="
chown -R braintracks:braintracks "$APP"
chmod -R a+rX "$APP/web"
chmod 600 "$APP/.env"
echo "== 重启服务 =="
systemctl restart brain-tracks
sleep 2
systemctl is-active brain-tracks
echo "== 自检 =="
curl -s http://127.0.0.1:3210/api/health; echo
curl -s http://127.0.0.1:3210/api/v1/content/manifest | head -c 120; echo
echo "== 完成 =="
