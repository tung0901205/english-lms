<#
.SYNOPSIS
    Sao lưu cơ sở dữ liệu MongoDB của hệ thống EngGo (English LMS) thành tệp nén .gz (T067).
.DESCRIPTION
    Đọc biến kết nối DB_URL từ tham số, biến môi trường hoặc tệp server/.env,
    thực thi mongodump nén gzip theo quy chuẩn đặt tên englms-YYYY-MM-DD.gz (T066),
    đồng thời tự động dọn các bản sao lưu ngày cũ quá số ngày lưu trữ (mặc định giữ 7 ngày).
#>
param(
    [string]$DbUrl = $env:DB_URL,
    [string]$OutputDir = "",
    [int]$RetainDays = 7
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    $OutputDir = Join-Path $RepoRoot "backup"
}

# Tự động nạp DB_URL từ server/.env nếu chưa truyền qua tham số hoặc biến môi trường
if ([string]::IsNullOrWhiteSpace($DbUrl)) {
    $EnvFile = Join-Path $RepoRoot "server\.env"
    if (Test-Path $EnvFile) {
        foreach ($line in Get-Content $EnvFile) {
            if ($line -match "^\s*DB_URL\s*=\s*(.+)\s*$") {
                $DbUrl = $Matches[1].Trim().Trim('"').Trim("'")
                break
            }
        }
    }
}

if ([string]::IsNullOrWhiteSpace($DbUrl)) {
    Write-Error "Không tìm thấy DB_URL. Hãy thiết lập biến môi trường DB_URL, cấu hình server/.env hoặc truyền tham số -DbUrl."
    exit 1
}

if (-not (Get-Command "mongodump" -ErrorAction SilentlyContinue)) {
    Write-Error "Chưa cài đặt MongoDB Database Tools (không tìm thấy lệnh 'mongodump' trong PATH)."
    exit 1
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$DateStamp = Get-Date -Format "yyyy-MM-dd"
$ArchiveFile = Join-Path $OutputDir "englms-$DateStamp.gz"

Write-Host "[EngGo Backup] Đang sao lưu MongoDB vào: $ArchiveFile ..."
& mongodump --uri="$DbUrl" --gzip --archive="$ArchiveFile"

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $ArchiveFile)) {
    Write-Error "Sao lưu MongoDB thất bại (mã thoát: $LASTEXITCODE)."
    exit 1
}

$FileInfo = Get-Item $ArchiveFile
Write-Host "[EngGo Backup] Hoàn tất sao lưu ($($FileInfo.Length) bytes): $ArchiveFile"

# Chính sách lưu giữ (T066): giữ lại các bản trong $RetainDays ngày gần nhất và các bản Chủ Nhật (4 tuần)
$DailyCutoff = (Get-Date).Date.AddDays(-$RetainDays)
$WeeklyCutoff = (Get-Date).Date.AddDays(-28)

Get-ChildItem -Path $OutputDir -Filter "englms-*.gz" | ForEach-Object {
    $fileDate = $_.LastWriteTime.Date
    $isWeeklySunday = ($fileDate.DayOfWeek -eq [DayOfWeek]::Sunday) -and ($fileDate -ge $WeeklyCutoff)
    if ($fileDate -lt $DailyCutoff -and -not $isWeeklySunday) {
        Write-Host "[EngGo Backup] Xóa bản sao lưu cũ quá hạn: $($_.Name)"
        Remove-Item -Path $_.FullName -Force
    }
}
