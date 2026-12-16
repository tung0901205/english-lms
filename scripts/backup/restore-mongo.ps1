<#
.SYNOPSIS
    Khôi phục cơ sở dữ liệu MongoDB của hệ thống EngGo (English LMS) từ tệp nén .gz (T067).
.DESCRIPTION
    Sử dụng mongorestore để phục hồi dữ liệu từ bản sao lưu englms-YYYY-MM-DD.gz (T066).
    Hỗ trợ cờ -Drop để xóa dữ liệu cũ trước khi nạp và yêu cầu xác nhận an toàn (trừ khi truyền -Force).
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$ArchivePath,
    [string]$DbUrl = $env:DB_URL,
    [switch]$Drop,
    [switch]$Force
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path $ArchivePath)) {
    Write-Error "Không tìm thấy tệp sao lưu: $ArchivePath"
    exit 1
}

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

if (-not (Get-Command "mongorestore" -ErrorAction SilentlyContinue)) {
    Write-Error "Chưa cài đặt MongoDB Database Tools (không tìm thấy lệnh 'mongorestore' trong PATH)."
    exit 1
}

if (-not $Force) {
    $modeNote = if ($Drop) { "CÓ XÓA collection hiện có (--drop)" } else { "gộp vào dữ liệu hiện có" }
    $confirm = Read-Host "Xác nhận khôi phục MongoDB từ '$ArchivePath' ($modeNote)? Nhập 'YES' để tiếp tục"
    if ($confirm -cne "YES") {
        Write-Host "[EngGo Restore] Đã hủy thao tác khôi phục."
        exit 0
    }
}

$RestoreArgs = @("--uri=$DbUrl", "--gzip", "--archive=$ArchivePath")
if ($Drop) {
    $RestoreArgs += "--drop"
}

Write-Host "[EngGo Restore] Đang khôi phục dữ liệu từ: $ArchivePath ..."
& mongorestore @RestoreArgs

if ($LASTEXITCODE -ne 0) {
    Write-Error "Khôi phục MongoDB thất bại (mã thoát: $LASTEXITCODE)."
    exit 1
}

Write-Host "[EngGo Restore] Khôi phục cơ sở dữ liệu thành công!"
