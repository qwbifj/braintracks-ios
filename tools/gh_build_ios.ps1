param(
    [Parameter(Mandatory = $true)][string]$Token,
    [string]$RepoName = "braintracks-ios"
)
# 用 GitHub Token 自动建仓库 → 推送 → 触发 macOS 构建 → 下载 IPA
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$api = "https://api.github.com"
$headers = @{
    Authorization          = "Bearer $Token"
    Accept                 = "application/vnd.github+json"
    "User-Agent"           = "braintracks-build"
    "X-GitHub-Api-Version" = "2022-11-28"
}

Write-Output "== 1. 校验 Token =="
$me = Invoke-RestMethod -Uri "$api/user" -Headers $headers
$owner = $me.login
Write-Output ("登录账号: {0}" -f $owner)
if (-not $me.plan -or $me.plan.name -eq $null) { Write-Output "(个人账号)" }

Write-Output "== 2. 创建仓库（已存在则跳过） =="
try {
    $null = Invoke-RestMethod -Method Post -Uri "$api/user/repos" -Headers $headers -Body (@{
            name        = $RepoName
            private     = $false
            description = "BrainTracks - iOS build"
            has_issues  = $false
        } | ConvertTo-Json)
    Write-Output ("已创建: https://github.com/{0}/{1}" -f $owner, $RepoName)
} catch {
    Write-Output "仓库已存在或创建失败，继续尝试推送"
}

Write-Output "== 3. 推送代码 =="
$remote = "https://x-access-token:$Token@github.com/$owner/$RepoName.git"
git remote remove origin 2>$null | Out-Null
git remote add origin $remote
git push -u origin main --force 2>&1 | Select-Object -Last 3
git remote set-url origin "https://github.com/$owner/$RepoName.git"

Write-Output "== 4. 等待工作流可用 =="
$wf = $null
for ($i = 0; $i -lt 20; $i++) {
    try {
        $wf = Invoke-RestMethod -Uri "$api/repos/$owner/$RepoName/actions/workflows/ios-build.yml" -Headers $headers
        break
    } catch { Start-Sleep -Seconds 6 }
}
if (-not $wf) { throw "找不到 ios-build.yml 工作流（可能 Token 缺少 workflow 权限）" }
Write-Output ("工作流: " + $wf.name)

Write-Output "== 5. 触发构建 =="
$null = Invoke-RestMethod -Method Post -Uri "$api/repos/$owner/$RepoName/actions/workflows/ios-build.yml/dispatches" -Headers $headers -Body (@{ ref = "main" } | ConvertTo-Json)
Start-Sleep -Seconds 10
$runId = $null
for ($i = 0; $i -lt 10; $i++) {
    $runs = Invoke-RestMethod -Uri "$api/repos/$owner/$RepoName/actions/runs?event=workflow_dispatch&per_page=5" -Headers $headers
    if ($runs.workflow_runs.Count -gt 0) { $runId = $runs.workflow_runs[0].id; break }
    Start-Sleep -Seconds 5
}
if (-not $runId) { throw "没有找到构建任务，请到仓库 Actions 页面查看" }
Write-Output ("构建任务: https://github.com/{0}/{1}/actions/runs/{2}" -f $owner, $RepoName, $runId)

Write-Output "== 6. 等待构建完成（macOS 上通常 5-12 分钟） =="
$status = ""
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 15
    $run = Invoke-RestMethod -Uri "$api/repos/$owner/$RepoName/actions/runs/$runId" -Headers $headers
    $status = $run.status
    Write-Output ("  [{0}] {1} / {2}" -f (Get-Date -Format "HH:mm:ss"), $run.status, $run.conclusion)
    if ($run.status -eq "completed") { break }
}
if ($status -ne "completed") { throw "构建超时，请到 Actions 页面查看" }
if ($run.conclusion -ne "success") {
    Write-Output "构建失败，最后步骤："
    $jobs = Invoke-RestMethod -Uri "$api/repos/$owner/$RepoName/actions/runs/$runId/jobs" -Headers $headers
    foreach ($j in $jobs.jobs) {
        foreach ($s in $j.steps) { if ($s.conclusion -eq "failure") { Write-Output ("  失败步骤: " + $s.name) } }
    }
    throw ("构建失败: " + $run.conclusion)
}

Write-Output "== 7. 下载 IPA =="
$arts = Invoke-RestMethod -Uri "$api/repos/$owner/$RepoName/actions/runs/$runId/artifacts" -Headers $headers
if ($arts.total_count -eq 0) { throw "构建成功但没有产物" }
$art = $arts.artifacts[0]
$zipPath = Join-Path $env:TEMP "braintracks-artifact.zip"
Invoke-WebRequest -Uri $art.archive_download_url -Headers $headers -OutFile $zipPath
$outDir = Join-Path $Root "dist\ios"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
Expand-Archive -Path $zipPath -DestinationPath $outDir -Force
$ipa = Get-ChildItem -Recurse $outDir -Filter *.ipa | Select-Object -First 1
if (-not $ipa) { throw "产物里没有 .ipa" }
$final = Join-Path $Root ("dist\" + $ipa.Name)
Copy-Item $ipa.FullName $final -Force
Write-Output ("IPA: " + $final + "  (" + [math]::Round($ipa.Length / 1MB, 1) + " MB)")
