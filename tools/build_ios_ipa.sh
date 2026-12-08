#!/bin/bash
# 在 macOS 上构建「未签名 IPA」，用于 TestFlight / 第三方签名分发
# 用法：bash tools/build_ios_ipa.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/ios-app"

echo "== 1. 依赖 =="
cd "$APP"
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund
fi

echo "== 2. 同步网页资源 =="
npx cap copy ios

echo "== 3. CocoaPods =="
cd "$APP/ios/App"
if ! command -v pod >/dev/null 2>&1; then
  echo "缺少 CocoaPods，请先执行：sudo gem install cocoapods"
  exit 1
fi
pod install --repo-update

echo "== 4. 编译（不签名） =="
xcodebuild \
  -workspace App.xcworkspace \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  build

echo "== 5. 打包成 IPA =="
APP_PATH="build/Build/Products/Release-iphoneos/App.app"
if [ ! -d "$APP_PATH" ]; then
  echo "未找到编译产物：$APP_PATH"
  exit 1
fi
rm -rf build/Payload build/BrainTracks-unsigned.ipa
mkdir -p build/Payload
cp -R "$APP_PATH" build/Payload/App.app
cd build
zip -qry BrainTracks-unsigned.ipa Payload

echo "== 完成 =="
ls -lh "$(pwd)/BrainTracks-unsigned.ipa"
echo "下一步：把该 IPA 交给签名渠道（自有证书 / TestFlight / 第三方签名平台）"
