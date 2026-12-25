# Script khởi chạy đồng thời tất cả 5 dịch vụ của hệ thống bán hàng SOA (Bài 2 -> Bài 6)
# Cách chạy: chuột phải -> Run with PowerShell, hoặc gõ .\start-all-services.ps1

$root = Split-Path -Parent $PSScriptRoot

$services = @(
  @{ Name = "Auth Service (3000)";     Dir = Join-Path $root "bai-thuc-hanh-1" },
  @{ Name = "Product Service (3001)";  Dir = Join-Path $root "product-service" },
  @{ Name = "Order Service (3002)";    Dir = Join-Path $root "order-service" },
  @{ Name = "Report Service (3003)";   Dir = Join-Path $root "report-service" },
  @{ Name = "Workflow Service (3004)"; Dir = Join-Path $root "workflow-service" }
)

foreach ($svc in $services) {
  if (Test-Path $svc.Dir) {
    Write-Host "Đang khởi chạy $($svc.Name) tại $($svc.Dir)..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$($svc.Dir)'; `$Host.UI.RawUI.WindowTitle = '$($svc.Name)'; npm run start:dev"
  } else {
    Write-Warning "Không tìm thấy thư mục: $($svc.Dir)"
  }
}

Write-Host ""
Write-Host "Đã gửi lệnh khởi chạy 5 dịch vụ!" -ForegroundColor Green
Write-Host "  - Giao diện Client Web: http://localhost:3004/" -ForegroundColor Yellow
Write-Host "  - Swagger API Docs:     http://localhost:3004/api-docs" -ForegroundColor Yellow
