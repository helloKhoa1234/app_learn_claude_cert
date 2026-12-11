# Claude Study · Team

Ứng dụng web ôn thi nội bộ cho 5 chứng chỉ Claude, với 1.389 câu từ 5 nguồn sau lọc trùng, 13 ghi chú tiếng Việt và 40 thuật ngữ.

## Mở bản chạy

Yêu cầu Node.js từ 22.13 trở lên và npm. Sau khi clone repo, chạy từ thư mục gốc:

```sh
npm --prefix claude-study/web ci
npm run dev
```

Truy cập http://127.0.0.1:4173. `npm ci` cài đúng các phiên bản trong lockfile và cần kết nối tới npm registry.

Mã nguồn ứng dụng và hướng dẫn chi tiết nằm trong [claude-study/web](claude-study/web/README.md). Dữ liệu dùng để phát hành nằm ở `claude-study/web/content`; bản dùng trên trình duyệt nằm ở `claude-study/web/public/data`.

## Những gì được lưu trong Git

Dự án dùng một Git repository tại thư mục gốc. `claude-study/web` là thư mục mã nguồn bình thường, không phải submodule.

- Giữ mã nguồn web, `package.json`, `package-lock.json`, cấu hình build (bao gồm `.openai/hosting.json`), tests và scripts.
- Giữ `claude-study/web/content`, `public/data`, source notices và tệp JSON 340 câu người dùng cung cấp. Bản clone có đủ 1.389 câu và toàn bộ dữ liệu ôn tập.
- Bỏ qua `claude-study/content/upstream/`: đây là các repo tải về lúc chuẩn bị nội dung. Các snapshot cần thiết đã có riêng trong `claude-study/web/content/source-data`, nên nhập lại dữ liệu mặc định không cần tải hay clone lại nguồn.
- Bỏ qua `node_modules`, `dist`, cache, kết quả kiểm thử và tệp môi trường cá nhân. Cài dependencies bằng `npm ci`; tạo bản build bằng `npm run build`.

Không cần `git submodule update`. Tiến độ học nằm trong localStorage của từng trình duyệt; muốn chuyển tiến độ sang máy khác, dùng Xuất/Nhập tiến độ trong Sổ tay.

Tiến độ lưu trên thiết bị; xuất/nhập bản sao lưu từ Sổ tay. Dịch thuật ngữ có sẵn dùng offline; dịch đoạn mới dùng MyMemory qua máy chủ và phụ thuộc hạn mức dịch vụ.

```sh
npm test
npm run test:e2e
npm run content:import
npm run content:sync
```

E2E cần ứng dụng đang chạy ở cổng 4173 và Google Chrome trên máy. Bản minh họa thiết kế ban đầu được giữ tại `output/claude-study-preview.html`.

Đợt bổ sung 11/12/2026 nhập 500 câu, gộp 10 câu diễn đạt lại trong ngân hàng cũ, giữ cảnh báo phiên bản và tiến độ. Mục Bộ đề & nguồn có báo cáo lọc trùng và 5 website luyện thêm.

Đã bổ sung tiếp 340 câu từ `claude-340-cau-hoi-dap-an-giai-thich.json` do người dùng cung cấp: CCAR-F 60 câu; CCAO-F, CCDV-F, CCDV-P, CCAR-P mỗi bộ 70 câu. Không phát hiện câu trùng mới bằng bộ kiểm tra hiện có. Mỗi câu giữ đáp án, lời giải chung, giải thích từng lựa chọn và tình huống nếu có. Tệp không khai báo phiên bản đề nên những câu này có cảnh báo chưa xác minh.

Mở **Thi thử > Đề đầy đủ theo nguồn > AI Certificates · Form 1 (JSON nội bộ)** để thi hoặc luyện cả bộ. Báo cáo kiểm tra nằm ở `claude-study/web/content/user-import-report.json`.
