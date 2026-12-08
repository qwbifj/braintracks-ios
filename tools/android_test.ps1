param(
    [string]$Action = "boot",
    [int]$X = 0,
    [int]$Y = 0,
    [string]$Name = "shot"
)
$ErrorActionPreference = "Continue"

$Tmp = $env:TEMP
$Sdk = Join-Path $Tmp "android-sdk"
$Emu = Join-Path $Sdk "emulator\emulator.exe"
$Adb = Join-Path $Sdk "platform-tools\adb.exe"
$Root = Split-Path -Parent $PSScriptRoot
$Shots = Join-Path $Root "shots\android"
New-Item -ItemType Directory -Force -Path $Shots | Out-Null
$Serial = "emulator-5556"

$env:JAVA_HOME = "E:\tools\jdk-21.0.12.1+1"
$env:ANDROID_SDK_ROOT = $Sdk
$env:ANDROID_HOME = $Sdk
$env:ANDROID_AVD_HOME = Join-Path $Tmp "avd"
New-Item -ItemType Directory -Force -Path (Join-Path $Tmp "emu-home") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Tmp "avd") | Out-Null
$env:ANDROID_EMULATOR_HOME = Join-Path $Tmp "emu-home"
$env:ANDROID_USER_HOME = Join-Path $Tmp "emu-home"
$env:USERPROFILE = Join-Path $Tmp "emu-home"
$env:HOME = Join-Path $Tmp "emu-home"

function Adb { & $Adb -s $Serial @args 2>&1 }
function Shot([string]$n) {
    $path = Join-Path $Shots "$n.png"
    $cmd = '"' + $Adb + '" -s ' + $Serial + ' exec-out screencap -p > "' + $path + '"'
    & cmd /c $cmd | Out-Null
    Write-Output ("shot {0} = {1} bytes" -f $n, (Get-Item $path).Length)
}

function EnsureAvd {
    $avdHome = Join-Path $Tmp "avd"
    $avdDir = Join-Path $avdHome "bt.avd"
    if (Test-Path (Join-Path $avdDir "config.ini")) { return }
    New-Item -ItemType Directory -Force -Path $avdDir | Out-Null
    $img = "system-images/android-30/default/x86_64/"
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
image.sysdir.1=$img
tag.id=default
tag.display=Default
disk.dataPartition.size=4096M
showDeviceFrame=no
skin.name=1080x2340
"@
    Set-Content -Path (Join-Path $avdDir "config.ini") -Value $cfg -Encoding ASCII
    $ini = @"
avd.ini.encoding=UTF-8
path=$avdDir
path.rel=avd/bt.avd
target=android-30
"@
    Set-Content -Path (Join-Path $avdHome "bt.ini") -Value $ini -Encoding ASCII
    Write-Output "avd created"
}

if ($Action -eq "boot") {
    EnsureAvd
    $running = (Adb devices) -match "emulator-5556\s+device"
    if (-not $running) {
        Write-Output "starting emulator..."
        $args = @("-avd", "bt", "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot",
                  "-gpu", "swiftshader_indirect", "-port", "5556", "-memory", "2048")
        Start-Process -FilePath $Emu -ArgumentList $args -RedirectStandardOutput (Join-Path $Tmp "emu-out.log") -RedirectStandardError (Join-Path $Tmp "emu-err.log") | Out-Null
    } else {
        Write-Output "emulator already running"
    }
    Write-Output "waiting for device..."
    & $Adb -s $Serial wait-for-device 2>&1 | Out-Null
    for ($i = 0; $i -lt 100; $i++) {
        $b = (Adb shell getprop sys.boot_completed) -join ""
        if ($b -match "1") { break }
        Start-Sleep -Seconds 4
    }
    Write-Output ("boot_completed=" + ((Adb shell getprop sys.boot_completed) -join ""))
    Adb shell settings put global window_animation_scale 0 | Out-Null
    Adb shell settings put global transition_animation_scale 0 | Out-Null
    Adb shell settings put global animator_duration_scale 0 | Out-Null
    Adb shell wm dismiss-keyguard | Out-Null
    Write-Output "installing apk..."
    Adb install -r (Join-Path $Root "dist\BrainTracks-1.0.0.apk") | Select-Object -Last 2
    Adb logcat -c | Out-Null
    Adb shell am start -n com.braintracks.app/.MainActivity | Select-Object -First 2
    Start-Sleep -Seconds 14
    Shot "01-home"
    Write-Output "== logcat =="
    (Adb logcat -d -v brief) | Select-String -Pattern "chromium|AndroidRuntime|Console" | Select-Object -Last 20
    exit 0
}

if ($Action -eq "tap") {
    Adb shell input tap $X $Y | Out-Null
    Start-Sleep -Seconds 3
    Shot $Name
    exit 0
}

if ($Action -eq "shot") {
    Shot $Name
    exit 0
}

if ($Action -eq "key") {
    Adb shell input keyevent $X | Out-Null
    Start-Sleep -Seconds 2
    Shot $Name
    exit 0
}

if ($Action -eq "text") {
    Adb shell uiautomator dump /sdcard/ui.xml | Out-Null
    & $Adb -s $Serial pull /sdcard/ui.xml (Join-Path $Tmp "ui.xml") | Out-Null
    [xml]$doc = Get-Content (Join-Path $Tmp "ui.xml") -Encoding UTF8
    $nodes = $doc.SelectNodes("//node[@text!='']")
    foreach ($n in $nodes) {
        $b = $n.bounds
        Write-Output ("{0}  {1}" -f $n.text, $b)
    }
    exit 0
}

if ($Action -eq "log") {
    (Adb logcat -d -v brief) | Select-String -Pattern "chromium|AndroidRuntime|Console|brain" | Select-Object -Last 40
    exit 0
}
