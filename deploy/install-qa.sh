#!/bin/sh
# 安装 Playwright + Chromium（仅用于截图验收）
export PATH=/usr/local/node24/bin:$PATH
export DEBIAN_FRONTEND=noninteractive
mkdir -p /opt/brain-tracks/qa
cd /opt/brain-tracks/qa || exit 1
if [ ! -f package.json ]; then
  npm init -y >/dev/null 2>&1
fi
echo "== npm install playwright =="
npm i playwright@1.49.1 --no-audit --no-fund --loglevel=error || exit 2
echo "== install chromium =="
npx playwright install --with-deps chromium || exit 3
echo "== version =="
node -e "console.log(require('playwright/package.json').version)"
echo "ALL_DONE"
