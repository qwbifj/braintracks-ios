# iOS 打包与分发说明

> 结论先说：**能打包，但"第三方签名分发"只能算临时方案**。iOS 的安装包必须用 macOS + Xcode 编译签名；第三方签名平台本质是拿企业证书或共享证书替你签，能装、能用，但随时可能被 Apple 吊销，且违反 Apple 开发者协议。想长期用，走 TestFlight 或 App Store。

---

## 1. 先说清楚三个硬约束

| 约束 | 说明 |
|---|---|
| **必须有 macOS** | iOS 编译、签名、上传都依赖 Xcode。Windows / Linux 无法直接产出 `.ipa`。可以用 Mac、租云 Mac，或用 GitHub Actions 的 macOS runner（本项目已配好） |
| **必须有签名身份** | 正规方式：Apple Developer 账号（个人/公司 $99/年，企业 $299/年）。没有账号就只能用第三方共享证书或自签（7 天过期） |
| **国内上架要备案** | 中国大陆 App Store 上架需要 **ICP 备案号**（2023 年起强制）；若按"游戏"类目上架还需要**版号**。本产品建议按"教育/健康"类目提交 |

---

## 2. 四条分发路线对比

| 方案 | 成本 | 需要 Mac | 稳定性 | 推送 | 审核 | 合规 |
|---|---|---|---|---|---|---|
| **PWA（Safari 添加到主屏幕）** | 域名 + 证书 | 否 | 高 | 有限（Web Push 需 iOS 16.4+ 且已添加到主屏） | 无 | 合规 |
| **TestFlight（官方内测）** | $99/年 | 是（或 CI） | 高 | 支持 | 轻审核（Beta App Review） | 合规，最多 1 万测试者，每个构建 90 天 |
| **App Store（正式上架）** | $99/年 + 备案 | 是 | 最高 | 支持 | 严格审核 | 需 ICP 备案；游戏类需版号 |
| **第三方签名分发** | 几十~几百元/年 | 是（出未签名 IPA） | **低，随时失效** | 不支持 | 无 | **违反 Apple 协议** |

### 第三方签名的真实风险（必须知道）

1. **证书随时被吊销**：共享企业证书被 Apple 批量封禁是常态，封了以后用户手机上的 App 直接"无法验证"，打不开、数据可能取不出来。
2. **不能推送、不能后台更新**，每次换签名都要用户重装。
3. **安全风险**：代签平台会重新打包你的 IPA，等于把你的安装包交给第三方；如果 App 内有账号体系，风险更高。
4. **违反协议**：企业证书只允许发给自家员工内部使用，公开分发违反 Apple Developer Program License Agreement，账号会被封。
5. **上架冲突**：如果以后想上 App Store，用同一 Bundle ID 的第三方签名版本可能影响迁移。

**结论**：第三方签名只适合"临时给人装一下看看"，不适合放真实用户和训练数据。

---

## 3. 本仓库已经准备好的东西

```
ios-app/                     Capacitor 6 的 iOS 工程（已配置好）
  capacitor.config.json      appId=com.braintracks.app，webDir=www
  www/                       打包进去的网页资源
  ios/App/App.xcodeproj      Xcode 工程（版本号 1.2.2 / build 6）
  ios/App/App/Info.plist     已配置：中文名、仅竖屏、ATS 允许访问 http 接口、深色状态栏
  ios/App/Podfile            CocoaPods 依赖
tools/build_ios_ipa.sh       macOS 上一键编译并打包「未签名 IPA」
.github/workflows/ios-build.yml  GitHub Actions：在 macOS runner 上自动出未签名 IPA
```

### 在 Mac 上构建（推荐）

```bash
# 前置：Xcode 15+、Node 20、CocoaPods（sudo gem install cocoapods）
cd ios-app && npm install
bash ../tools/build_ios_ipa.sh
# 产物：ios-app/ios/App/build/BrainTracks-unsigned.ipa
```

### 没有 Mac：用 GitHub Actions

把仓库推到 GitHub → Actions → `ios-unsigned-ipa` → Run workflow，跑完在 Artifact 里下载
`BrainTracks-unsigned-ipa`（macOS runner 对公开仓库免费，私有仓库每月 2000 分钟）。

---

## 4. 拿到未签名 IPA 之后

### 路线 A：TestFlight（推荐给内测）

1. 用 Apple Developer 账号在 App Store Connect 建 App（Bundle ID 用 `com.braintracks.app`）；
2. Mac 上用 Xcode 打开 `ios-app/ios/App/App.xcworkspace`，配置 Team 与签名；
3. Product → Archive → Distribute App → App Store Connect → Upload；
4. 在 App Store Connect 添加测试员（邮箱），对方装 TestFlight 后即可安装；
5. 每个构建 90 天有效，可反复上传新版本。

### 路线 B：第三方签名平台

1. 用上面的脚本出**未签名 IPA**；
2. 上传到签名平台（如蒲公英/fir.im 的签名服务，或其他代签服务），选择证书签名；
3. 平台返回 itms-services 安装链接，用户在 Safari 打开安装 → 设置里"信任"描述文件；
4. 注意：证书吊销后需要重新签名分发；不要把正式账号数据放进去。

### 路线 C：PWA（零签名，最省事）

1. 需要一个域名 + HTTPS（当前服务器 80 端口未备案被拦截，8090 端口可用但无证书）；
2. 配好 HTTPS 后，iPhone Safari 打开 → 分享 → "添加到主屏幕"，图标、全屏、离线缓存都能用；
3. 无需 Apple 账号、无需审核、随时更新。

> 现在的部署是 `http://211.101.233.9:8090`，iOS 上 PWA 的部分能力（离线缓存、主屏图标）会因为非 HTTPS 受限。要做 PWA，需要先解决域名与证书。

---

## 5. 上架前还要处理的点

- **接口改 HTTPS**：现在 iOS 工程里为 http 接口开了 ATS 例外（`NSAllowsArbitraryLoads`），App Store 审核可能追问，最好把 `http://211.101.233.9:8090` 换成 HTTPS 域名后去掉这个例外；
- **隐私政策**：账号体系要提供隐私政策链接与账号注销入口；
- **类目**：按"教育"或"健康健美"提交，避免"游戏"类目触发版号要求；
- **宣传口径**：不要写"提升智商""治疗注意力缺陷"，保持"训练与测量工具"的表述；
- **账号删除**：App Store 要求提供删除账号能力（目前后台可加）。

---

## 6. 建议

| 你的目标 | 建议方案 |
|---|---|
| 先让身边人装上用 | **PWA**（配域名 HTTPS）或 TestFlight |
| 小范围内测收集反馈 | **TestFlight** |
| 公开给所有人下载 | **App Store**（先办备案） |
| 只是今天想给人看一眼 | 第三方签名可以，但别长期用 |

如果确定要走 iOS，告诉我你的情况（有没有 Mac / 有没有 Apple 开发者账号 / 有没有域名），我可以把对应的后续步骤直接做完：
- 有域名 → 我配 HTTPS + PWA 清单，iOS 上"添加到主屏幕"即可；
- 有 Mac + 账号 → 我把 Xcode 签名配置、App Store Connect 信息、隐私政策页都准备好；
- 都没有 → 先用 GitHub Actions 出未签名 IPA，交给你选定的签名渠道。
