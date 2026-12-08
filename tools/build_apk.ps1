# Build Android APK without Gradle (aapt2 + javac + d8 + zipalign + apksigner)
# Build happens in an ASCII temp dir because aapt2 cannot open non-ASCII paths.
$ErrorActionPreference = "Continue"

$RootSrc = Split-Path -Parent $PSScriptRoot
$Sdk     = "E:\tools\android-re"
$Bt      = Join-Path $Sdk "build-tools\35.0.0"
$Jar     = Join-Path $Sdk "platforms\android-14\android.jar"
$Jdk     = "E:\tools\jdk-21.0.12.1+1"
$Javac   = Join-Path $Jdk "bin\javac.exe"
$Keytool = Join-Path $Jdk "bin\keytool.exe"

$Work = Join-Path $env:TEMP "bt_android_build"
if (Test-Path $Work) { Remove-Item -Recurse -Force $Work }
New-Item -ItemType Directory -Force -Path $Work | Out-Null
$AppBuild = Join-Path $Work "app"
$DistWork = Join-Path $Work "dist"
New-Item -ItemType Directory -Force -Path $AppBuild, $DistWork | Out-Null

Write-Output ("work dir: " + $Work)

Write-Output "== 0. copy sources =="
Copy-Item -Recurse -Force (Join-Path $RootSrc "android\AndroidManifest.xml") $AppBuild
Copy-Item -Recurse -Force (Join-Path $RootSrc "android\res") $AppBuild
Copy-Item -Recurse -Force (Join-Path $RootSrc "android\java") $AppBuild
New-Item -ItemType Directory -Force -Path (Join-Path $AppBuild "assets\www") | Out-Null

Write-Output "== 1. sync web assets =="
$webItems = Get-ChildItem (Join-Path $RootSrc "web") -Force | Where-Object { $_.Name -ne "app" }
foreach ($it in $webItems) { Copy-Item -Recurse -Force $it.FullName (Join-Path $AppBuild "assets\www") }
$webSize = (Get-ChildItem -Recurse (Join-Path $AppBuild "assets\www") | Measure-Object Length -Sum).Sum
Write-Output ("assets: {0:N0} KB" -f ($webSize / 1KB))

Write-Output "== 2. compile resources =="
& (Join-Path $Bt "aapt2.exe") compile --dir (Join-Path $AppBuild "res") -o (Join-Path $Work "res.zip")
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

Write-Output "== 3. link resources + manifest =="
& (Join-Path $Bt "aapt2.exe") link `
    -o (Join-Path $Work "base.apk") `
    -I $Jar `
    --manifest (Join-Path $AppBuild "AndroidManifest.xml") `
    -R (Join-Path $Work "res.zip") `
    --java (Join-Path $Work "gen") `
    --auto-add-overlay
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Output "== 4. javac =="
$SrcFiles = @()
$SrcFiles += Get-ChildItem -Recurse -Filter *.java (Join-Path $AppBuild "java") | ForEach-Object { $_.FullName }
$SrcFiles += Get-ChildItem -Recurse -Filter *.java (Join-Path $Work "gen") | ForEach-Object { $_.FullName }
$classesDir = Join-Path $Work "classes"
New-Item -ItemType Directory -Force -Path $classesDir | Out-Null
& $Javac -encoding UTF-8 -source 8 -target 8 -nowarn -bootclasspath $Jar -classpath $Jar -d $classesDir $SrcFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Output "== 5. dex =="
$classFiles = Get-ChildItem -Recurse -Filter *.class $classesDir | ForEach-Object { $_.FullName }
& (Join-Path $Bt "d8.bat") --lib $Jar --min-api 23 --output $Work $classFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

Write-Output "== 6. pack apk (python) =="
$apkPath = Join-Path $Work "unsigned.apk"
$packer = Join-Path $RootSrc "tools\pack_apk.py"
python $packer (Join-Path $Work "base.apk") (Join-Path $AppBuild "assets") (Join-Path $Work "classes.dex") $apkPath
if ($LASTEXITCODE -ne 0) { throw "pack failed" }
Write-Output "== 7. zipalign =="
& (Join-Path $Bt "zipalign.exe") -f -p 4 $apkPath (Join-Path $Work "aligned.apk")
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

Write-Output "== 8. sign =="
$Ks = Join-Path $Work "braintracks.keystore"
if (Test-Path (Join-Path $RootSrc "android\keystore\braintracks.keystore")) {
    Copy-Item (Join-Path $RootSrc "android\keystore\braintracks.keystore") $Ks
} else {
    & $Keytool -genkeypair -v -keystore $Ks -alias braintracks -keyalg RSA -keysize 2048 -validity 10950 `
        -storepass braintracks2026 -keypass braintracks2026 `
        -dname "CN=BrainTracks, OU=Game, O=BrainTracks, L=Beijing, C=CN" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "keystore generation failed" }
    New-Item -ItemType Directory -Force -Path (Join-Path $RootSrc "android\keystore") | Out-Null
    Copy-Item $Ks (Join-Path $RootSrc "android\keystore\braintracks.keystore")
}
$finalApk = Join-Path $DistWork "BrainTracks-1.2.2.apk"
& (Join-Path $Bt "apksigner.bat") sign `
    --ks $Ks --ks-key-alias braintracks `
    --ks-pass pass:braintracks2026 --key-pass pass:braintracks2026 `
    --min-sdk-version 23 `
    --out $finalApk (Join-Path $Work "aligned.apk")
if ($LASTEXITCODE -ne 0) { throw "sign failed" }

Write-Output "== 9. verify =="
& (Join-Path $Bt "apksigner.bat") verify --print-certs $finalApk | Select-Object -First 5
& (Join-Path $Bt "aapt2.exe") dump badging $finalApk | Select-Object -First 4

Write-Output "== 10. copy out =="
$Dist = Join-Path $RootSrc "dist"
New-Item -ItemType Directory -Force -Path $Dist | Out-Null
Copy-Item -Force $finalApk (Join-Path $Dist "BrainTracks-1.2.2.apk")
$size = (Get-Item (Join-Path $Dist "BrainTracks-1.2.2.apk")).Length
Write-Output ("APK: dist\BrainTracks-1.2.2.apk  ({0:N1} MB)" -f ($size / 1MB))
