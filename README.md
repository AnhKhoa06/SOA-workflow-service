# BÁO CÁO BÀI THỰC HÀNH SỐ 6

## Kết nối quy trình và kiểm thử các dịch vụ (Sales Workflow)

## Hình ảnh minh chứng kiểm thử giao diện, Swagger & MySQL

### 1. Đăng nhập xác thực JWT & trạng thái hoạt động của 4 dịch vụ (3000–3003)
![Đăng nhập và trạng thái 4 dịch vụ](docs/01-login-health.png)

### 2. Bước 1 — Chọn sản phẩm từ Product Service và tính toán giỏ hàng
![Chọn sản phẩm và giỏ hàng](docs/02-chon-san-pham-gio-hang.png)

### 3. Bước 2, 3, 4 — Tạo đơn hàng, thêm `order_items`, trừ tồn kho và Live SOA Trace
![Tạo đơn hàng và Live SOA Trace](docs/03-tao-don-va-trace.png)

### 4. Quản lý danh sách đơn hàng theo trạng thái (`pending`, `completed`, `cancelled`)
![Quản lý đơn hàng](docs/04-quan-ly-don-hang.png)

### 5. Bước 5 — Thống kê KPI bán hàng & biểu đồ doanh thu, chi phí, lợi nhuận theo sản phẩm
![Thống kê KPI và biểu đồ bán hàng](docs/05-thong-ke-bao-cao.png)

### 6. Bước 5 — Bảng báo cáo theo đơn hàng (`GET /reports/orders`) và theo sản phẩm (`GET /reports/products`)
![Bảng báo cáo đơn hàng và sản phẩm](docs/05-thong-ke-bao-cao-02.png)

### 7. Xem chi tiết báo cáo đơn hàng (`GET /reports/orders/:id`)
![Chi tiết báo cáo đơn hàng](docs/06-chi-tiet-bao-cao.png)

### 8. Kiểm thử RESTful API qua Swagger UI (`http://localhost:3004/api-docs`)
![Swagger API Docs](docs/07-swagger-api.png)

### 9. Kiểm tra dữ liệu nhật ký quy trình trong MySQL Workbench (`workflow_db.workflow_executions`)
![Bảng workflow_executions trong MySQL - phần 1](docs/08-mysql-workflow-db-01.png)

![Bảng workflow_executions trong MySQL - phần 2](docs/08-mysql-workflow-db-02.png)

---

## 1. Mục tiêu

- Xây dựng quy trình bán hàng hoàn chỉnh kết nối các dịch vụ độc lập đã thực hiện ở các bài thực hành trước:
  - Dịch vụ xác thực JWT (Bài 2 — cổng `3000`)
  - Dịch vụ quản lý sản phẩm (Bài 3 — cổng `3001`)
  - Dịch vụ quản lý đơn hàng (Bài 4 — cổng `3002`)
  - Dịch vụ báo cáo thống kê (Bài 5 — cổng `3003`)
- Cung cấp dịch vụ điều phối quy trình (`workflow-service`, cổng `3004`) và giao diện người dùng thân thiện (Client Web UI) để thao tác nghiệp vụ bán hàng.
- Kiểm thử hoạt động của quy trình qua **Trình duyệt (Web UI)**, **Swagger UI** và **Postman**.

## 2. Công nghệ

NestJS (TypeScript), MySQL (MySQL Workbench), TypeORM, Axios, Swagger (`@nestjs/swagger`), HTML/CSS/JavaScript thuần, Postman.

## 3. Kiến trúc tổng thể SOA và tính độc lập giữa các dịch vụ

| Dịch vụ | Thư mục | Cổng | Cơ sở dữ liệu |
| --- | --- | --- | --- |
| Xác thực (Bài 2) | `bai-thuc-hanh-1` | `3000` | `bai_thuc_hanh_2` (`User`) |
| Sản phẩm (Bài 3) | `product-service` | `3001` | `product_db` (`products`) |
| Đơn hàng (Bài 4) | `order-service` | `3002` | `order_db` (`orders`, `order_items`) |
| Báo cáo (Bài 5) | `report-service` | `3003` | `report_db` (`orders_reports`, `product_reports`) |
| **Quy trình bán hàng (Bài 6)** | **`workflow-service`** | **`3004`** | **`workflow_db` (`workflow_executions`)** |

**Nguyên tắc SOA được đảm bảo:**
- `workflow-service` chạy độc lập tại cổng `3004` và chỉ thao tác với cơ sở dữ liệu riêng `workflow_db` để lưu nhật ký thực thi quy trình (`workflow_executions`).
- Không truy cập trực tiếp vào cơ sở dữ liệu của 4 dịch vụ còn lại; toàn bộ dữ liệu sản phẩm, đơn hàng, báo cáo và xác thực đều đi qua RESTful API HTTP và chuyển tiếp nguyên JWT token (`Authorization: Bearer <token>`).

## 4. Cơ sở dữ liệu (`workflow_db`)

Script tạo cơ sở dữ liệu: [database/workflow_db.sql](database/workflow_db.sql)

Bảng `workflow_executions` lưu vết từng phiên chạy quy trình:
- `id`: Khóa chính tự tăng.
- `order_id`, `order_report_id`: ID lưu vết sang `order-service` và `report-service`.
- `customer_name`, `customer_email`, `total_amount`: Thông tin khách hàng và tổng tiền đơn hàng.
- `payment_method`, `shipping_provider`, `shipping_address`: Thông tin thanh toán và vận chuyển giả lập bên thứ 3.
- `status`: Trạng thái quy trình (`created`, `completed`, `reported`, `cancelled`).
- `steps_log` (`JSON`): Danh sách chi tiết từng lời gọi HTTP tới các dịch vụ con (phương thức, URL, mã HTTP, thời gian phản hồi, tóm tắt kết quả).

## 5. Luồng nghiệp vụ quy trình mua hàng

### Bước 0: Xác thực người dùng
- `POST /api/auth/login` → tự động mã hóa Base64 mật khẩu (nếu chưa encode) và gọi `POST localhost:3000/login` lấy JWT `access_token`.
- Mọi endpoint `/workflow/*` đều đi qua `AuthMiddleware` gọi `POST localhost:3000/auth`.

### Bước 1: Khách hàng xem và chọn sản phẩm
- `GET /workflow/products` → gọi `GET localhost:3001/products`, bổ sung trạng thái tồn kho (`in_stock`, `low_stock`, `out_of_stock`).

### Bước 2: Tạo đơn hàng, thêm chi tiết mặt hàng và trừ tồn kho
- `POST /workflow/orders` thực hiện tuần tự:
  1. Gộp các dòng trùng `productId`, gọi `GET localhost:3001/products/:id` kiểm tra tồn kho và giới hạn `DECIMAL(10, 2)` (≤ 99.999.999,99đ).
  2. Gọi `POST localhost:3002/orders` để tạo đơn hàng với sản phẩm đầu tiên.
  3. Gọi `POST localhost:3002/order_items` để thêm các sản phẩm tiếp theo vào đơn hàng.
  4. Gọi `PUT localhost:3001/products/:id` để cập nhật (trừ) số lượng tồn kho của từng sản phẩm.
  5. Nếu xảy ra lỗi giữa chừng, hệ thống tự động thực hiện **Saga Compensation** (hoàn tồn kho đã trừ và xóa đơn hàng dở dang).
- Ngoài ra, `POST /workflow/orders/:id/items` cho phép thêm sản phẩm bổ sung vào đơn đang ở trạng thái `pending` (`POST localhost:3002/order_items` + `PUT localhost:3001/products/:id`).

### Bước 3: Cập nhật trạng thái đơn hàng khi thanh toán & vận chuyển
- `PUT /workflow/orders/:id/status` (giả lập dịch vụ thanh toán và vận chuyển bên thứ 3 đã hoàn tất):
  - Gọi `PUT localhost:3002/orders/:id` với `{ "status": "completed" }`.
  - Nếu chuyển từ `pending` → `cancelled`, hệ thống tự động gọi `PUT localhost:3001/products/:id` để hoàn lại số lượng tồn kho.

### Bước 4: Tạo báo cáo đơn hàng và báo cáo sản phẩm
- `POST /workflow/orders/:id/reports`:
  1. Gọi `POST localhost:3003/reports/orders` với `{ "orderId": id }` để tạo báo cáo đơn hàng (tính `total_revenue`, `total_cost`, `total_profit`).
  2. Với từng `productId` duy nhất trong đơn hàng, gọi `POST localhost:3003/reports/products` với `{ "orderReportId", "productId" }` (ghi nhận `total_sold`, `revenue`, `cost`, `profit`, `stock_quantity`).

### Quy trình trọn gói 1-Click
- `POST /workflow/purchase` thực thi liên hoàn toàn bộ Bước 1 → Bước 2 → Bước 3 → Bước 4 trong một yêu cầu và trả về toàn bộ nhật ký API (`steps`).

### Bước 5: Thống kê bán hàng
- `GET /workflow/reports/orders` → gọi `GET localhost:3003/reports/orders` (ghép thêm thông tin khách hàng).
- `GET /workflow/reports/orders/:id` → gọi `GET localhost:3003/reports/orders/:id`.
- `GET /workflow/reports/products` → gọi `GET localhost:3003/reports/products` (ghép thêm tên sản phẩm và tồn kho hiện tại).
- `GET /workflow/reports/products/:id` → gọi `GET localhost:3003/reports/products/:id`.
- `GET /workflow/reports/summary` → tổng hợp KPI doanh thu, chi phí, lợi nhuận, biên lợi nhuận, giá trị tồn kho và xếp hạng sản phẩm bán chạy.

## 6. Hướng dẫn chạy và kiểm thử

### 6.1. Chuẩn bị cơ sở dữ liệu MySQL
Mở MySQL Workbench (user `root`, password `123456`) và chạy script:
- `database/workflow_db.sql` (cùng các script `product_db.sql`, `order_db.sql`, `report_db.sql` và DB bài 2 nếu chưa tạo).

### 6.2. Khởi chạy cả 5 dịch vụ
Chạy nhanh tất cả 5 dịch vụ bằng PowerShell:
```powershell
cd c:\Users\anhkh\NestProjects\workflow-service
.\start-all-services.ps1
```
Hoặc chạy từng dịch vụ trong từng terminal:
```powershell
# Terminal 1 - Auth (3000)
cd c:\Users\anhkh\NestProjects\bai-thuc-hanh-1; npm run start:dev

# Terminal 2 - Product (3001)
cd c:\Users\anhkh\NestProjects\product-service; npm run start:dev

# Terminal 3 - Order (3002)
cd c:\Users\anhkh\NestProjects\order-service; npm run start:dev

# Terminal 4 - Report (3003)
cd c:\Users\anhkh\NestProjects\report-service; npm run start:dev

# Terminal 5 - Workflow (3004)
cd c:\Users\anhkh\NestProjects\workflow-service; npm run start:dev
```

### 6.3. Kiểm thử qua 3 cách
1. **Trình duyệt (Client Web UI):** Mở `http://localhost:3004/`
   - Đăng nhập (hoặc đăng ký tài khoản mới), chọn sản phẩm vào giỏ, chạy quy trình từng bước hoặc 1-Click, theo dõi **Live SOA Trace**, quản lý đơn hàng, xem biểu đồ thống kê & lịch sử quy trình MySQL.
2. **Swagger UI:** Mở `http://localhost:3004/api-docs`
   - Gọi `POST /api/auth/login` để lấy `access_token`, bấm nút **Authorize** ở góc trên bên phải và dán token, sau đó kiểm thử từng API `/workflow/*`.
3. **Postman:** Import file [docs/Lab6-Workflow.postman_collection.json](docs/Lab6-Workflow.postman_collection.json) vào Postman và chạy lần lượt các request từ `0.1` đến `Bước 5`.

## 7. Kết quả kiểm thử

| Trường hợp kiểm thử | Kết quả |
| --- | --- |
| `GET /api/health` (kiểm tra cả 4 dịch vụ 3000–3003) | `200` (`healthy`) |
| `GET /` (Giao diện Client Web UI) & `GET /api-docs` (Swagger UI) | `200` |
| `GET /workflow/products` không có JWT token | `401 Unauthorized` |
| `POST /api/auth/login` (tự động Base64 → Auth Service) | `201` (nhận `access_token`) |
| `POST /workflow/orders` nhiều SP (`POST /orders` + `POST /order_items` + `PUT /products/:id`) | `201` (trừ tồn kho chính xác) |
| `POST /workflow/orders/:id/items` thêm mặt hàng vào đơn `pending` | `201` (tính lại tổng tiền & trừ kho) |
| `PUT /workflow/orders/:id/status` (`completed`) | `200` |
| `POST /workflow/orders/:id/reports` (`POST /reports/orders` + `POST /reports/products`) | `201` (tính doanh thu, chi phí, lợi nhuận, tồn kho) |
| `POST /workflow/purchase` (trọn gói 4 bước trong 1 API) | `201` (đủ 11 lời gọi SOA HTTP trong trace) |
| `PUT /workflow/orders/:id/status` (`cancelled`) | `200` (tự động hoàn lại tồn kho sản phẩm) |
| `GET /workflow/reports/orders`, `/orders/:id`, `/products`, `/products/:id`, `/summary` | `200` |
| `GET /workflow/history` (dữ liệu lưu trong `workflow_db.workflow_executions`) | `200` |
| Unit test (`npm test`) & Lint (`npm run lint`) | `4/4 passed`, `0 errors` |

## 8. Kết luận

Đã hoàn thiện dịch vụ kết nối quy trình bán hàng `workflow-service` (cổng `3004`, cơ sở dữ liệu riêng `workflow_db`) kết hợp giao diện Client Web thân thiện và tài liệu Swagger UI. Hệ thống liên kết trọn vẹn quy trình mua hàng, cập nhật tồn kho, hoàn tất thanh toán/vận chuyển và lập báo cáo thống kê giữa các dịch vụ Auth (`3000`), Product (`3001`), Order (`3002`), Report (`3003`) hoàn toàn thông qua API HTTP, đảm bảo đúng nguyên tắc của kiến trúc SOA.


