# Power Guardian — Máy đo điện áp và cảnh báo nguồn

**Power Guardian** là hệ thống giám sát và bảo vệ nguồn điện một chiều (DC), được xây dựng trong đồ án môn **Hệ thống nhúng** của **Nhóm 07**. Dự án kết hợp phần cứng **ESP32-S3 và INA219** với website để đo lường, theo dõi trạng thái nguồn, cảnh báo bất thường và điều khiển cấp điện cho tải.

Hệ thống có thể hoạt động trực tiếp tại mô hình thông qua màn hình, nút nhấn và các thiết bị cảnh báo, đồng thời hỗ trợ giám sát từ xa qua mạng. Ngoài firmware cho thiết bị thật, dự án còn có bộ giả lập để thử nghiệm các chức năng phần mềm khi chưa kết nối phần cứng.

## Mục tiêu dự án

- Xây dựng mô hình đo điện áp, dòng điện và theo dõi mức tiêu thụ của nguồn DC.
- Phát hiện các trạng thái bất thường, đưa ra cảnh báo và ngắt tải khi cần bảo vệ.
- Kết nối thiết bị nhúng với website để giám sát, điều khiển và lưu lịch sử vận hành.
- Vận dụng kiến thức về cảm biến, vi điều khiển, giao tiếp mạng và phát triển ứng dụng Web vào một hệ thống hoàn chỉnh.

## Chức năng chính

| Nhóm chức năng | Mô tả |
| --- | --- |
| Đo lường | Đọc điện áp, dòng điện từ INA219; tính công suất tức thời và điện năng tiêu thụ tích lũy. |
| Hiển thị tại thiết bị | Hiển thị các thông số và trạng thái hoạt động trên màn hình TFT ST7735. |
| Cảnh báo và bảo vệ | Cảnh báo bằng LED, buzzer; điều khiển relay ngắt nguồn tải khi xảy ra điều kiện bảo vệ. |
| Giám sát từ xa | Cập nhật thông số, biểu đồ, trạng thái kết nối và trạng thái relay trên website. |
| Điều khiển và cấu hình | Bật/tắt relay tại thiết bị hoặc từ website; điều chỉnh các ngưỡng bảo vệ. |
| Lịch sử và báo cáo | Xem sự kiện, nhật ký thao tác và xuất dữ liệu ra Excel để theo dõi, đối chiếu. |
| Ước tính chi phí điện | Tính chi phí từ điện năng tích lũy dựa trên bảng giá điện mẫu theo bậc. |
| Giả lập thiết bị | Tạo dữ liệu đo và mô phỏng một số tình huống lỗi để thử nghiệm luồng hoạt động. |

## Kiến trúc tổng quan

```mermaid
flowchart LR
    Sensor[INA219] --> Device[ESP32-S3]
    Device --> Output[TFT / LED / Buzzer / Relay]
    Device <-->|Wi-Fi / MQTT| Broker[Mosquitto]
    Simulator[Thiết bị giả lập] <-->|MQTT| Broker
    Broker <--> Backend[Backend Node.js]
    Backend <--> Database[(PostgreSQL)]
    Backend <-->|REST API / WebSocket| Website[Website React]
```

Hệ thống được tổ chức thành các thành phần chính:

- **Thiết bị nhúng:** thu thập dữ liệu cảm biến, xử lý cảnh báo, điều khiển relay và hiển thị trạng thái tại chỗ.
- **MQTT broker:** trung gian truyền dữ liệu đo, trạng thái và lệnh điều khiển giữa thiết bị với backend.
- **Backend:** tiếp nhận và lưu dữ liệu, xử lý yêu cầu từ website, gửi lệnh xuống thiết bị và cung cấp cập nhật theo thời gian thực.
- **Website:** giao diện để người dùng theo dõi thông số, thao tác điều khiển, cấu hình và xem báo cáo.
- **Cơ sở dữ liệu:** lưu thông tin thiết bị, ngưỡng cấu hình, dữ liệu đo, sự kiện và nhật ký hoạt động.

Thiết bị thật và bộ giả lập là hai lựa chọn nguồn dữ liệu cho cùng mô hình. Khi thử nghiệm, chỉ sử dụng một nguồn với cùng mã thiết bị để tránh dữ liệu bị trộn lẫn.

## Phần cứng và công nghệ

### Phần cứng

| Thành phần | Vai trò |
| --- | --- |
| ESP32-S3 | Bộ điều khiển trung tâm, xử lý dữ liệu và kết nối Wi-Fi. |
| INA219 | Đo điện áp và dòng điện trên đường cấp nguồn DC. |
| TFT ST7735 | Hiển thị thông số và trạng thái hoạt động ngay tại thiết bị. |
| Relay | Đóng/ngắt nguồn cấp chung cho cụm tải. |
| LED và buzzer | Thông báo trạng thái bình thường, cảnh báo và bảo vệ. |
| Nút nhấn | Gửi yêu cầu bật/tắt nguồn cấp cho tải tại chỗ. |
| Cụm tải thử nghiệm | Năm nhánh tải LED có công tắc riêng để thay đổi mức tiêu thụ. |

Các công tắc trên từng nhánh tải được thao tác trực tiếp; relay điều khiển nguồn cấp chung cho toàn bộ cụm tải.

### Phần mềm

| Thành phần | Công nghệ sử dụng |
| --- | --- |
| Firmware | C++ trên nền tảng Arduino cho ESP32. |
| Backend | Node.js, Express, MQTT.js, WebSocket. |
| Frontend | React, Vite, Tailwind CSS, Recharts. |
| Lưu trữ | PostgreSQL. |
| Truyền thông | MQTT giữa thiết bị và backend; REST API, WebSocket giữa backend và website. |
| Triển khai | Docker Compose, Mosquitto và Nginx; có cấu hình mẫu cho máy chủ Linux. |

## Giao diện website

Website có chức năng đăng nhập và được chia thành bốn trang:

| Trang | Nội dung |
| --- | --- |
| **Tổng quan** | Theo dõi điện áp, dòng điện, công suất, điện năng, biểu đồ, kết nối và điều khiển relay. |
| **Tiền điện** | Hiển thị điện năng tích lũy, chi phí ước tính và phân bổ theo các bậc giá mẫu. |
| **Ngưỡng bảo vệ** | Cấu hình ngưỡng sụt áp, quá áp, quá dòng, quá công suất và thời gian trễ ngắt. |
| **Báo cáo** | Xem các sự kiện, nhật ký thao tác và tải báo cáo Excel. |

Giao diện hỗ trợ chế độ sáng/tối. Dữ liệu mới được cập nhật qua WebSocket để người dùng theo dõi mà không cần tải lại trang.

## Nguyên lý hoạt động

1. ESP32-S3 đọc điện áp và dòng điện từ INA219, tính công suất và tích lũy điện năng theo thời gian.
2. Dữ liệu được so sánh với các ngưỡng cấu hình để xác định trạng thái bình thường, gần ngưỡng, cảnh báo hoặc cần bảo vệ.
3. Thiết bị cập nhật màn hình TFT, LED, buzzer và relay theo trạng thái thực tế.
4. Thông số và sự kiện được gửi qua MQTT đến backend để lưu vào PostgreSQL và hiển thị trên website.
5. Khi người dùng điều khiển hoặc đổi ngưỡng từ website, backend gửi lệnh xuống thiết bị; thiết bị xử lý và phản hồi kết quả để giao diện cập nhật.

Cơ chế cảnh báo và bảo vệ được phân biệt như sau:

| Tình huống | Phản ứng của hệ thống |
| --- | --- |
| Dòng điện hoặc công suất gần giới hạn | Hiển thị trạng thái gần ngưỡng. |
| Sụt áp | Kích hoạt cảnh báo, không tự ngắt relay chỉ vì sụt áp. |
| Quá áp, quá dòng hoặc quá công suất | Ngắt relay khi điều kiện vượt ngưỡng kéo dài đủ thời gian trễ. |
| Lỗi cảm biến | Ngắt hoặc giữ relay ở trạng thái OFF. |
| Điều kiện phục hồi sau ngắt bảo vệ | Chờ yêu cầu bật mới và kiểm tra lại điều kiện cho phép. |

Logic đo lường, cảnh báo và bảo vệ chạy trực tiếp trên ESP32-S3 nên vẫn hoạt động khi mất Wi-Fi hoặc MQTT. Khi đó, việc cập nhật website và điều khiển từ xa sẽ bị gián đoạn.

## Cấu trúc dự án

```text
HE_THONG_NHUNG/
├── backend/          # API, xử lý MQTT, lưu dữ liệu và xuất báo cáo
├── frontend/         # Website giám sát và điều khiển
├── code_phan_cung/   # Firmware cho ESP32-S3 và các thiết bị ngoại vi
├── simulator/       # Thiết bị ảo, dữ liệu đo và tình huống lỗi
├── mosquitto/       # Cấu hình MQTT broker
├── deploy/          # Cấu hình triển khai máy chủ
├── tests/           # Kiểm thử các chức năng của hệ thống
├── docker-compose.yml
└── Nhom_07_*        # Báo cáo và slide thuyết trình
```

## Chạy thử bằng Docker

Dự án có thể chạy demo bằng thiết bị giả lập. Chuẩn bị Docker và Docker Compose, sau đó tạo hoặc bổ sung file `.env` tại thư mục gốc với hai biến bắt buộc:

```dotenv
POSTGRES_PASSWORD=replace_with_database_password
ADMIN_PASSWORD=replace_with_admin_password
```

Khởi động các dịch vụ, bao gồm simulator:

```bash
docker compose --profile demo up -d --build
```

Truy cập **http://localhost:3000**, đăng nhập bằng tài khoản **admin** và mật khẩu đã đặt trong `ADMIN_PASSWORD`. Các dịch vụ gồm PostgreSQL, Mosquitto, backend, frontend và simulator; dữ liệu ban đầu được backend khởi tạo tự động.

Dừng hệ thống bằng `docker compose --profile demo down`. Khi dùng phần cứng thật, cần thay cấu hình Wi-Fi, MQTT và khóa thiết bị trong firmware cho phù hợp; thiết bị phải truy cập được broker. Không chạy đồng thời thiết bị thật và simulator với cùng mã thiết bị.

## Phạm vi và giới hạn

Mô hình phục vụ học tập và thử nghiệm với **nguồn DC điện áp thấp, tải công suất nhỏ**. Giao diện hiện tập trung theo dõi một thiết bị mẫu, chưa có chức năng quản lý nhiều thiết bị hoặc nhiều tài khoản.

Chi phí điện sử dụng bảng giá mẫu và điện năng tích lũy, chưa chia theo kỳ hóa đơn tháng. Bộ giả lập hỗ trợ thử nghiệm phần mềm, còn độ chính xác đo lường và khả năng bảo vệ thực tế phụ thuộc vào phần cứng, cách đấu nối và điều kiện vận hành.

## Nhóm thực hiện

**Môn học:** Hệ thống nhúng — Lớp `ESYS431080_07`  
**Giảng viên hướng dẫn:** ThS. Võ Lê Phúc Hậu

| Thành viên | MSSV | Phụ trách |
| --- | --- | --- |
| Phạm Hồng Anh | 24162008 | Lập trình hệ thống nhúng |
| Nguyễn Lê Hữu Chí | 24162012 | Thiết kế và thi công phần cứng |
| Phạm Hữu Ngọc | 24162081 | Phát triển website IoT |

## Tài liệu

- [Báo cáo tiểu luận — PDF](Nhom_07_Bao_Cao_Tieu_Luan.pdf)
- [Báo cáo tiểu luận — DOCX](Nhom_07_Bao_Cao_Tieu_Luan.docx)
- [Slide thuyết trình — PPTX](Nhom_07_Thuyet_Trinh.pptx)
