"""Patch the Capacitor iOS project: ATS for the HTTP API, portrait-only, versions."""
import io
import json
import re

ROOT = "ios-app"

# 1) capacitor.config.json -> UTF-8 without BOM
cfg_path = ROOT + "/capacitor.config.json"
cfg = json.load(io.open(cfg_path, encoding="utf-8-sig"))
cfg.pop("bundledWebRuntime", None)
io.open(cfg_path, "w", encoding="utf-8", newline="\n").write(
    json.dumps(cfg, ensure_ascii=False, indent=2) + "\n"
)

# 2) Info.plist
p = ROOT + "/ios/App/App/Info.plist"
s = io.open(p, encoding="utf-8").read()

s = re.sub(
    r"<key>CFBundleDisplayName</key>\s*<string>.*?</string>",
    "<key>CFBundleDisplayName</key>\n\t<string>脑力双轨</string>",
    s, flags=re.S,
)
s = re.sub(
    r"<key>UISupportedInterfaceOrientations</key>\s*<array>.*?</array>",
    "<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>",
    s, flags=re.S,
)

# 仅当还没有 ATS 配置时插入
if "NSAppTransportSecurity" not in s:
    ats = """\t<key>NSAppTransportSecurity</key>
\t<dict>
\t\t<key>NSAllowsArbitraryLoads</key>
\t\t<true/>
\t</dict>
\t<key>UIStatusBarStyle</key>
\t<string>UIStatusBarStyleLightContent</string>
\t<key>UIViewControllerBasedStatusBarAppearance</key>
\t<true/>
</dict>
</plist>"""
    s = re.sub(
        r"\t<key>UIViewControllerBasedStatusBarAppearance</key>\s*<true/>\s*</dict>\s*</plist>",
        ats, s,
    )
io.open(p, "w", encoding="utf-8", newline="\n").write(s)

# 3) 版本号
pb = ROOT + "/ios/App/App.xcodeproj/project.pbxproj"
t = io.open(pb, encoding="utf-8").read()
t = t.replace("MARKETING_VERSION = 1.0;", "MARKETING_VERSION = 1.2.2;")
t = t.replace("CURRENT_PROJECT_VERSION = 1;", "CURRENT_PROJECT_VERSION = 6;")
io.open(pb, "w", encoding="utf-8", newline="\n").write(t)

print("display name ok:", "脑力双轨" in s)
print("ATS ok:", "NSAppTransportSecurity" in s)
print("portrait ok:", s.count("UIInterfaceOrientationLandscape") == 0)
print("marketing version:", t.count("MARKETING_VERSION = 1.2.2;"))
