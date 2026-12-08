# 脑力双轨 · BrainTracks

成人认知训练手机游戏：**前额叶训练**（工作记忆 / 抑制控制 / 认知灵活）+ **逻辑能力训练**（演绎 / 归纳 / 类比 / 空间 / 综合）。
双模式 × 入门/提高/挑战三档 × 216 关，关卡数据服务端下发，支持热更新；同时提供安卓 APK。

- 线上地址：<http://211.101.233.9:8090>
- 安卓包：<http://211.101.233.9:8090/app/BrainTracks-1.2.2.apk>
- 管理后台：<http://211.101.233.9:8090/admin>

> 说明：服务器 80 端口因未备案被运营商拦截，因此对外使用 **8090** 端口。

---

## 1. 目录结构

```
web/                纯静态前端（无构建步骤，ES Module）
  index.html
  app.css
  js/
    app.js          路由与界面
    api.js          接口封装（含安卓端 API 基址）
    content.js      内容包加载 / 校验 / 缓存
    scoring.js      星级、五维、脑力指数
    store.js        本地存档
    rng.js          可复现随机数
    sha256.js       纯 JS 哈希（HTTP 下也能校验内容包）
    audio.js        WebAudio 合成音效
    ui.js           DOM/Canvas 小工具
    games/          11 个玩法
      base.js  mcq.js  generators.js  index.js
      nback.js gonogo.js stroop.js switching.js wmshelf.js
  content/builtin.json   内置兜底关卡（离线可玩）
  app/BrainTracks-1.0.0.apk  安卓包（由构建脚本产出）

server/
  app.js            零依赖 Node 服务（node:http + node:sqlite）
  admin.html        管理后台页面

content/levels/     服务端下发的关卡包（pfc-core.json / logic-core.json）
content/versions/   发布归档（用于回滚）

ios-app/            iOS 工程（Capacitor 6 + WKWebView，含 Xcode 工程）
android/            安卓壳工程（WebView + 资源拦截）
  AndroidManifest.xml
  java/com/braintracks/app/MainActivity.java
  res/              图标、主题、网络配置

deploy/             nginx 配置、systemd 单元、部署脚本
tools/              构建与运维脚本（关卡生成、APK 构建、截图验收等）
docs/               策划案与说明
dist/               构建产物（APK）
```

## 2. 玩法一览

| 模式 | 玩法 | 训练靶点 |
|---|---|---|
| 前额叶 | 回声矩阵（双 N-back，支持 3×3 / 4×3 / 4×4） | 工作记忆更新 |
| 前额叶 | 数字矩阵（舒尔特方格：乱序数字按 1→N 点击） | 视觉搜索 / 注意维持 |
| 前额叶 | 冲动刹车（Go/No-Go + Stop-Signal + 规则反转） | 反应抑制 |
| 前额叶 | 色彩冲突（Stroop + Flanker + 规则切换） | 干扰控制 |
| 前额叶 | 规则换挡（任务切换） | 认知灵活性 |
| 前额叶 | 记忆货架（序列 + 中途更新 + 倒序/双任务） | 工作记忆容量 |
| 逻辑 | 数列规律 / 矩阵推理 / 命题逻辑 / 类比推理 / 空间推理 / 综合谜题 | 演绎、归纳、类比、空间、约束求解 |

难度参数、星级阈值全部在关卡 JSON 里，改配置即可调难度。

## 3. 本地运行

```powershell
# 终端 1：启动服务端（同时会托管 web 静态文件）
$env:BT_PORT="3210"; $env:BT_ADMIN_PASSWORD="testpass"; node server\app.js
# 打开 http://127.0.0.1:3210
```

数据默认写到 `data/braintracks.db`（SQLite，自动建表）。

## 4. 部署到服务器

```powershell
# 1) 重新生成关卡（改了 tools/gen_levels.mjs 时）
node tools\gen_levels.mjs
# 2) 打包 web + server + content + deploy
tar -czf bt-deploy.tar.gz web server content\levels deploy
# 3) 上传并执行更新脚本（首次部署用 deploy/setup-remote.sh）
python tools\remote_put.py bt-deploy.tar.gz /tmp/bt-deploy.tar.gz
python tools\remote_run.py deploy\update-remote.sh
```

服务端：`systemctl status brain-tracks`，配置在 `/opt/brain-tracks/.env`（含管理密码）。

## 5. 安卓 APK 构建

前置：JDK 21、Android SDK build-tools 35、platforms android-14(API34)。

```powershell
powershell -ExecutionPolicy Bypass -File tools\build_apk.ps1
# 产物：dist\BrainTracks-1.0.0.apk（发布签名，可直接安装）
```

构建脚本不使用 Gradle：`aapt2` 编译资源 → `javac` → `d8` → 塞入 `classes.dex` → `zipalign` → `apksigner`。
APK 内置整套网页资源，通过虚拟域名 `https://appassets.local` 提供（避免 `file://` 下 ES Module 被 CORS 拦截），
接口请求指向 `http://211.101.233.9:8090`，服务端已开启 CORS。

## 6. 关卡热更新

1. 打开 `/admin`，用 `.env` 里的 `BT_ADMIN_PASSWORD` 登录；
2. 左侧选关卡 → 右侧改 JSON（比如把 `isi` 从 2500 改成 2200）→ 保存；
3. 点「发布新版本」→ 生成新 `contentVersion`，客户端下次进入自动拉取新包；
4. 出问题点「回滚到上一版」，回到上一个已归档版本。

客户端逻辑：`manifest` → 校验 `sha256` → 写入本地缓存 → 校验通过才切换；失败自动回退到旧包/内置包。

## 7. 测试与验收

- 网页端：服务器上装 Playwright，`tools/cmd/qa-run.sh` 批量截图 18 个界面（首页、关卡图、5 个前额叶玩法、6 个逻辑玩法、数据、设置、结算）。
- 安卓端：`tools/android_test.ps1`（无头模拟器安装 APK、启动、截图、抓日志）。
- 生成器正确性：`node tools/check_generators.mjs`（校验选项数量、答案下标、去重）。

## 8. 数据与隐私

只存匿名游客 ID、昵称、成绩与反应时；不采集通讯录/位置/健康数据。成绩用于排行与个人进度，可清空。
本应用是训练与测量工具，不是医疗器械。

---

## 9. 交付说明（当前线上状态）

| 项 | 内容 |
|---|---|
| 网页版 | <http://211.101.233.9:8090> |
| 安卓包 | <http://211.101.233.9:8090/app/BrainTracks-1.2.2.apk> （约 115 KB，Android 8.0+） |
| 管理后台 | <http://211.101.233.9:8090/admin> |
| 管理密码 | 在服务器 `/opt/brain-tracks/.env` 的 `BT_ADMIN_PASSWORD` |
| 服务管理 | `systemctl status/restart brain-tracks`；Nginx 站点 `/etc/nginx/sites-available/brain-tracks` |
| 数据 | `/opt/brain-tracks/data/braintracks.db`（SQLite，WAL） |

### 已知限制

- 服务器 80 端口被运营商按"未备案"拦截，因此对外用 **8090**；配好域名备案后可切到 80/443。
- 目前是 HTTP，浏览器端的 Service Worker / PWA 安装能力受限（安卓 APK 不受影响，资源已内置）。
- APK 用自签名证书（`android/keystore/braintracks.keystore`，口令 `braintracks2026`），安装时需允许"未知来源"；上架应用商店需换正式签名。
- 只做了 Android；iOS 需要 Mac + 开发者证书，可复用同一套 web 资源再包一层。

### 热更新怎么用

后台改关卡 → 保存 → 发布新版本 → 客户端（网页或 App）下次进入自动拉新包；出错一键回滚。
当前内容版本：`2026.12.08.4`。

### 已完成的验证

- 网页端：18 个界面截图全部通过、0 控制台报错（`tools/cmd/qa-run.sh`）。
- 安卓端：无头模拟器 Pixel 5（Android 11）安装 APK → 启动 → 完整打完一关 → 结算 → 成绩写入服务器数据库。
- 题目生成器：`node tools/check_generators.mjs` 校验选项数/答案下标/去重全部通过。
---

## 10. 账号与云端训练数据（v1.1.0）

### 使用方式

1. 底部导航新增 **「我的」**：可查看当前身份、累计训练/星级/脑力指数/连续天数；
2. 游客可直接玩；点「注册账号」设置用户名 + 密码，**当前游客进度会自动升级到新账号**（不丢数据）；
3. 登录后可改 **昵称**、从 **12 款头像**里挑一个；
4. 换设备/重装后，在「我的」登录同一账号，训练记录、星级、五维评分、头像昵称全部自动取回；
5. 「云端训练记录」可查看账号下的历史成绩。

### 服务端账号接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/v1/auth/guest` | 领取游客身份 |
| POST | `/api/v1/auth/register` | 注册（携带游客 token 时会把游客升级为账号并保留数据） |
| POST | `/api/v1/auth/login` | 登录，返回 token 与完整档案 |
| POST | `/api/v1/auth/logout` | 注销当前 token |
| GET | `/api/v1/profile` | 档案：昵称、头像、五维、各关星级、累计数据 |
| PATCH | `/api/v1/profile` | 修改昵称 / 头像 / 五维 / 连续天数 |
| GET | `/api/v1/history` | 云端训练记录（最近 N 条） |
| POST | `/api/v1/progress` | 把本机进度合并到账号（登录时自动调用） |

### 安全与实现

- 密码用 `scrypt` + 随机盐哈希存储，不落明文；登录失败按 IP 限流（10 次 / 10 分钟）。
- token 为 32+ 位随机串，服务端只存 `sha256(token)`；每次登录签发新 token，支持多设备同时在线。
- 训练成绩在服务端复算星级与分数，客户端上报只作参考。
---

## 11. 数字矩阵（v1.2 新增）

参考抖音/小红书上流行的「舒尔特方格」训练法，新增前额叶玩法 **数字矩阵**：

- **规则**：数字打乱分布在画布上，按 1→N 依次点击；点错闪红并计错。
- **三种排布之外的形状**：矩形网格（3×4 / 4×4 / 5×4 / 5×5 / 6×6，**不再是正方形**）、环形（多圈同心）、蜂窝（六边形错位）、散点（随机不重叠）。
- **进阶规则**：正反交替（1→N 再 N→1）、红黑双色交替（红1→黑1→红2→黑2）。
- **难度递进**：12/16/20 → 25 → 36 个数字；提高档起隐藏「下一个」提示，挑战档上双色与散点。
- **评分**：正确率 + 完成用时（`completionMs`），3★ 需正确率 ≥95% 且用时达标。

配套改动：

- 回声矩阵（N-back）网格支持 **4×3、4×4** 等非正方形布局，挑战档 16 格 3-back，难度明显提升。
- 关卡总数 198 → **216**（前额叶 90 → 108）。
- 五维中「认知灵活」维度会吸收数字矩阵成绩。
- 自动化验收：`deploy/qa-numbers-interaction.mjs` 用真实点击验证「命中推进 / 点错不推进 / 双色交替正确」。
### v1.2.1 修复

- 规则换挡 / 色彩冲突 / 冲动刹车 的规则提示从画面下方移到 **最上方通栏**，与「看顶部提示」的说明一致；
- 冲动刹车每轮重置顶部规则条，不再残留上一轮的「停！」；
- 倒计时结束后清空多余的引导提示，避免与规则条重复。
---

## 12. v1.2.2 全玩法自检记录

对 12 个玩法逐个「亲手」跑通并核对说明与逻辑，修复了 5 个真实问题：

| # | 玩法 | 问题 | 修复 |
|---|---|---|---|
| 1 | 冲动刹车 | 规则反转形同虚设：屏幕直接写「点/停」，反转后行为不变 | 改为只显示颜色圆点（青/红），顶部规则条决定含义；反转时红=点、青=停 |
| 2 | 空间推理 | 立方体展开图相对面判断错误（甲-戊/乙-丁/丙-己 全错） | 按真实折叠计算改为 甲-丙、丁-戊、乙-己 |
| 3 | 记忆货架 | 连续「换货」时只提示最后一次，第一次的替换无感知 | 逐个替换不同位置并逐个展示「换货 1/2、2/2」 |
| 4 | 规则换挡 | 卡片与线索同时出现，所谓「准备时间」只是延迟作答 | 先出线索、留出准备时间，再翻卡片 |
| 5 | 数字矩阵 | 结算守卫写反，完成后不出结算页（回归 bug） | 修正完成/超时结束流程 |

同时调整：

- 回声矩阵说明改为「入门 3×3、提高 4×3、挑战 4×4」，与实现一致；
- 数字矩阵结算页增加「完成用时」指标。

### 自动化验收

- **通关测试**：12 个玩法各跑一局到结算页，全部 `hasResult=true`、控制台 0 报错（`deploy/qa-playall.mjs`，分 3 批执行）。
- **逻辑正确性**（`tools/check_logic.mjs`）：
  - 数列：还原缺失项后必须满足等差/等比/斐波那契/交替/二阶差/递推/质数之一（360 组随机种子）；
  - 三段论：用 512 个集合模型枚举，验证正确答案在所有模型下成立、干扰项均可被推翻（150 组）；
  - 真假话：真话唯一、答案与唯一解一致（100 组）；
  - 天平换算：答案 = 各级倍数乘积（120 组）；
  - 立方体展开图：独立实现折叠算法计算相对面，与实际出题一致（54 题）。
- **布局检查**（`tools/check_layouts.mjs`）：12–36 格 × 矩形/环形/蜂窝/散点，全部在画布内且无重叠。
---

## 13. iOS 打包与分发

已准备好 Capacitor iOS 工程，但 **iOS 安装包必须在 macOS 上用 Xcode 编译签名**（Windows 出不了 .ipa）。

- 工程：`ios-app/`（appId `com.braintracks.app`，版本 1.2.2/build 6，已配置中文名、竖屏、ATS 允许 http 接口）
- Mac 一键构建未签名 IPA：`bash tools/build_ios_ipa.sh`
- 没有 Mac：用 `.github/workflows/ios-build.yml` 在 GitHub Actions 的 macOS runner 上构建
- 三种分发方式对比（TestFlight / App Store / 第三方签名 / PWA）、风险与步骤：见 [docs/iOS-打包与分发.md](docs/iOS-打包与分发.md)

**结论**：第三方签名能装能用，但证书随时会被吊销、违反 Apple 协议、不能推送；长期用建议 TestFlight 或 App Store，图省事就走 PWA（需域名 + HTTPS）。