param(
    [switch]$KeepRunning,
    [string]$Flow = "home",
    [string]$Play = "",
    [string]$Screen = ""
)
$ErrorActionPreference = "Continue"

$Tmp = $env:TEMP
$Sdk = Join-Path $Tmp "android-sdk"
$Emu = Join-Path $Sdk "emulator\emulator.exe"
$Adb = Join-Path $Sdk "platform-tools\adb.exe"
$Root = Split-Path -Parent $PSScriptRoot
$Shots = Join-Path $Root "shots\android"
New-Item -ItemType Directory -Force -Path $Shots | Out-Null
$S = "emulator-5556"

$env:JAVA_HOME = "E:\tools\jdk-21.0.12.1+1"
$env:ANDROID_SDK_ROOT = $Sdk
$env:ANDROID_HOME = $Sdk
$env:ANDROID_AVD_HOME = Join-Path $Tmp "avd"
$env:ANDROID_EMULATOR_HOME = Join-Path $Tmp "emu-home"
$env:ANDROID_USER_HOME = Join-Path $Tmp "emu-home"
$env:USERPROFILE = Join-Path $Tmp "emu-home"
$env:HOME = Join-Path $Tmp "emu-home"

function Adb { & $Adb -s $S @args 2>&1 }
function Shot([string]$n) {
    $path = Join-Path $Shots "$n.png"
    if (Test-Path $path) { Remove-Item -Force $path }
    for ($i = 0; $i -lt 3; $i++) {
        Adb shell screencap -p /sdcard/shot.png | Out-Null
        & $Adb -s $S pull /sdcard/shot.png $path 2>&1 | Out-Null
        if ((Test-Path $path) -and ((Get-Item $path).Length -gt 2000)) { break }
        # 备用：exec-out 直接管道
        $cmd = '"' + $Adb + '" -s ' + $S + ' exec-out screencap -p > "' + $path + '"'
        & cmd /c $cmd | Out-Null
        if ((Test-Path $path) -and ((Get-Item $path).Length -gt 2000)) { break }
        Start-Sleep -Seconds 2
    }
    $len = (Get-Item $path -ErrorAction SilentlyContinue).Length
    Write-Output ("shot {0} = {1} bytes" -f $n, $len)
}
function DumpUi {
    Adb shell uiautomator dump /sdcard/ui.xml | Out-Null
    & $Adb -s $S pull /sdcard/ui.xml (Join-Path $Tmp "ui.xml") 2>&1 | Out-Null
    try { return [xml](Get-Content (Join-Path $Tmp "ui.xml") -Encoding UTF8) } catch { return $null }
}
function TapText([string]$text) {
    $doc = DumpUi
    if (-not $doc) { Write-Output "ui dump null"; return $false }
    $node = $doc.SelectSingleNode("//node[contains(@text,'$text')]")
    if (-not $node) { Write-Output ("text not found: " + $text); return $false }
    if ($node.bounds -match "\[(\d+),(\d+)\]\[(\d+),(\d+)\]") {
        $cx = ([int]$Matches[1] + [int]$Matches[3]) / 2
        $cy = ([int]$Matches[2] + [int]$Matches[4]) / 2
        Write-Output ("tap '{0}' at {1},{2}" -f $text, $cx, $cy)
        Adb shell input tap $cx $cy | Out-Null
        Start-Sleep -Seconds 3
        return $true
    }
    return $false
}

function EnsureAvd {
    $avdHome = Join-Path $Tmp "avd"
    $avdDir = Join-Path $avdHome "bt.avd"
    New-Item -ItemType Directory -Force -Path $avdDir | Out-Null
    if (Test-Path (Join-Path $avdDir "config.ini")) { return }
    $cfg = @"
AvdId=bt
avd.ini.encoding=UTF-8
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=4
hw.ramSize=2048
vm.heapSize=256
hw.lcd.width=1080
hw.lcd.height=2340
hw.lcd.density=440
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.keyboard=yes
hw.mainKeys=no
hw.device.name=pixel_5
hw.device.manufacturer=Google
image.sysdir.1=system-images/android-30/default/x86_64/
tag.id=default
tag.display=Default
disk.dataPartition.size=4096M
showDeviceFrame=no
skin.name=1080x2340
"@
    Set-Content -Path (Join-Path $avdDir "config.ini") -Value $cfg -Encoding ASCII
    $ini = "avd.ini.encoding=UTF-8`r`npath=$avdDir`r`npath.rel=avd/bt.avd`r`ntarget=android-30"
    Set-Content -Path (Join-Path $avdHome "bt.ini") -Value $ini -Encoding ASCII
}

Write-Output "== start emulator =="
EnsureAvd
& $Adb kill-server 2>&1 | Out-Null
$args = @("-avd", "bt", "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot",
          "-gpu", "swiftshader_indirect", "-port", "5556", "-memory", "2048")
Start-Process -FilePath $Emu -ArgumentList $args -RedirectStandardOutput (Join-Path $Tmp "emu-out.log") -RedirectStandardError (Join-Path $Tmp "emu-err.log") | Out-Null
& $Adb -s $S wait-for-device 2>&1 | Out-Null
$booted = $false
for ($i = 0; $i -lt 60; $i++) {
    $b = (Adb shell getprop sys.boot_completed) -join ""
    if ($b -match "1") { $booted = $true; break }
    Start-Sleep -Seconds 4
}
Write-Output ("booted=" + $booted)
if (-not $booted) {
    Get-Content (Join-Path $Tmp "emu-err.log") -Tail 10
    exit 2
}
Adb shell settings put global window_animation_scale 0 | Out-Null
Adb shell settings put global transition_animation_scale 0 | Out-Null
Adb shell settings put global animator_duration_scale 0 | Out-Null
Adb shell wm dismiss-keyguard | Out-Null

Write-Output "== install =="
Adb install -r (Join-Path $Root "dist\BrainTracks-1.1.0.apk") | Select-Object -Last 1
Adb logcat -c | Out-Null
if ($Play -ne "") {
    Adb shell am start -n com.braintracks.app/.MainActivity -e play $Play | Select-Object -First 1
} elseif ($Screen -ne "") {
    Adb shell am start -n com.braintracks.app/.MainActivity -e screen $Screen | Select-Object -First 1
} else {
    Adb shell am start -n com.braintracks.app/.MainActivity | Select-Object -First 1
}
Start-Sleep -Seconds 16
Shot "01-home"

Write-Output "== ui dump (first 25 texts) =="
$doc = DumpUi
if ($doc) {
    $nodes = $doc.SelectNodes("//node[@text!='']")
    $i = 0
    foreach ($n in $nodes) {
        if ($i -ge 25) { break }
        Write-Output ("  [{0}] {1}" -f $n.bounds, $n.text)
        $i++
    }
} else {
    Write-Output "  no ui dump"
}

if ($Flow -eq "mine2") {
    Adb shell input tap 775 1257 | Out-Null
    Start-Sleep -Seconds 2
    Adb shell input tap 430 500 | Out-Null
    Start-Sleep -Milliseconds 500
    Adb shell input text "adbqa02" | Out-Null
    Start-Sleep -Milliseconds 500
    Adb shell input tap 430 690 | Out-Null
    Start-Sleep -Milliseconds 400
    Adb shell input text "adb123456" | Out-Null
    Start-Sleep -Milliseconds 500
    Shot "22-filled"
    Adb shell input tap 430 855 | Out-Null
    Start-Sleep -Seconds 6
    Shot "23-logged-in"
    Adb shell input keyevent 4 | Out-Null
    Start-Sleep -Seconds 1
    Shot "24-mine-logged-in"
}

if ($Flow -eq "mine") {
    Adb shell input tap 775 1257 | Out-Null
    Start-Sleep -Seconds 2
    Shot "20-register-sheet"
    Adb shell input tap 540 1700 | Out-Null
    Start-Sleep -Milliseconds 600
    Adb shell input text "adbqa01" | Out-Null
    Start-Sleep -Milliseconds 400
    Adb shell input keyevent 4 | Out-Null
    Start-Sleep -Milliseconds 600
    Shot "21-typed-user"
}

if ($Flow -eq "play") {
    Start-Sleep -Seconds 6
    Shot "10-play1"
    Start-Sleep -Seconds 4
    Shot "11-play2"
    Adb shell input tap 270 2180 | Out-Null
    Start-Sleep -Seconds 2
    Shot "12-tapleft"
    Adb shell input tap 810 2180 | Out-Null
    Start-Sleep -Seconds 2
    Shot "13-tapright"
    Start-Sleep -Seconds 6
    Shot "14-later"
    Start-Sleep -Seconds 55
    Shot "15-result"
}

if ($Flow -notin @("home","play","mine","mine2")) {
    Write-Output "== flow: pfc entry =="
    TapText "前额叶训练" | Out-Null
    Start-Sleep -Seconds 2
    Shot "02-mode"
    TapText "入门" | Out-Null
    Start-Sleep -Seconds 2
    Shot "03-levels"
    TapText "01" | Out-Null
    Start-Sleep -Seconds 2
    Shot "04-prematch"
    # 开始按钮在页面下方，先上滑
    Adb shell input swipe 540 1900 540 700 300 | Out-Null
    Start-Sleep -Seconds 1
    Shot "04b-prematch-scrolled"
    TapText "开始训练" | Out-Null
    Start-Sleep -Seconds 4
    Shot "05-gameplay"
    Start-Sleep -Seconds 5
    Shot "06-gameplay2"
    Start-Sleep -Seconds 5
    Shot "07-gameplay3"
}

Write-Output "== logcat errors =="
(Adb logcat -d -v brief) | Select-String -Pattern "BTDebug|BTConsole" | Select-Object -Last 30

if (-not $KeepRunning) {
    Write-Output "== stop emulator =="
    & $Adb -s $S emu kill 2>&1 | Out-Null
    Start-Sleep -Seconds 2
}
Write-Output "DONE"
