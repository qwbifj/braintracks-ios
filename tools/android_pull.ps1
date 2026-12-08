$ErrorActionPreference = "Continue"
$Tmp = $env:TEMP
$Sdk = Join-Path $Tmp "android-sdk"
$Emu = Join-Path $Sdk "emulator\emulator.exe"
$Adb = Join-Path $Sdk "platform-tools\adb.exe"
$Root = Split-Path -Parent $PSScriptRoot
$S = "emulator-5556"
$env:ANDROID_SDK_ROOT = $Sdk; $env:ANDROID_HOME = $Sdk
$env:ANDROID_AVD_HOME = Join-Path $Tmp "avd"
$env:ANDROID_EMULATOR_HOME = Join-Path $Tmp "emu-home"
$env:ANDROID_USER_HOME = Join-Path $Tmp "emu-home"
$env:USERPROFILE = Join-Path $Tmp "emu-home"
$env:HOME = Join-Path $Tmp "emu-home"

function Adb { & $Adb -s $S @args 2>&1 }

Start-Process -FilePath $Emu -ArgumentList @("-avd","bt","-no-window","-no-audio","-no-boot-anim","-no-snapshot","-gpu","swiftshader_indirect","-port","5556") -RedirectStandardOutput (Join-Path $Tmp "emu-out.log") -RedirectStandardError (Join-Path $Tmp "emu-err.log") | Out-Null
& $Adb -s $S wait-for-device 2>&1 | Out-Null
for ($i = 0; $i -lt 60; $i++) {
    if (((Adb shell getprop sys.boot_completed) -join "") -match "1") { break }
    Start-Sleep -Seconds 4
}
Write-Output "booted"
$path = (Adb shell pm path com.braintracks.app) -join ""
Write-Output ("pm path: " + $path)
$apkPath = ($path -replace "package:", "").Trim()
if ($apkPath) {
    Adb pull $apkPath (Join-Path $Tmp "installed.apk") | Out-Null
    $local = Get-Item (Join-Path $Tmp "installed.apk") -ErrorAction SilentlyContinue
    if ($local) {
        Write-Output ("installed apk size: " + $local.Length)
        Write-Output ("local dist size: " + (Get-Item (Join-Path $Root "dist\BrainTracks-1.0.0.apk")).Length)
    }
}
& $Adb -s $S emu kill 2>&1 | Out-Null
Write-Output "DONE"
