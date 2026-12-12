# Claude Study · Team

Web học và luyện thi nội bộ cho CCAO-F, CCDV-F, CCDV-P, CCAR-F, CCAR-P.

## Chạy tại máy

Yêu cầu Node.js 22.13 trở lên.

```sh
npm install
npm run dev -- --port 4173
```

Mở http://127.0.0.1:4173. Ứng dụng không yêu cầu tài khoản. Tiến độ, bài đang làm, từ vựng và ghi chú lưu trong localStorage của trình duyệt. Sổ tay có xuất/nhập JSON để sao lưu hoặc chuyển thiết bị. Không có đồng bộ tiến độ giữa thành viên hay thiết bị.

## Nội dung và chức năng

- 1.389 câu sau lọc trùng: CCAO-F 318, CCDV-F 188, CCDV-P 170, CCAR-F 397, CCAR-P 316.
- 4 nguồn snapshot công khai: Preporato (150), Amey Thakur (399 sau gộp 10 câu trùng), Zero to Hero / codedevloper (410), Alexio Cassani (90). Lưu commit, đường dẫn gốc và attribution.
- 1 nguồn JSON do người dùng cung cấp: AI Certificates (340 câu Form 1). Giữ mã gốc, SHA-256 tệp, ngày thu thập, URL nguồn, đáp án và 1.406 giải thích từng lựa chọn; 46 câu nhiều đáp án và 70 tình huống CCAR-P được giữ đầy đủ.
- 5 liên kết luyện ngoài: AI Certificates, AI Cert Guides, TimoLabs, Certprep / Kevin Burns, Udemy. Riêng 340 câu AI Certificates đã được nhập từ JSON người dùng; các liên kết không tự làm tăng số câu.
- 13 ghi chú học tiếng Việt có liên kết tài liệu chính thức; 40 thuật ngữ.
- Luyện theo chủ đề, nguồn hoặc bộ câu hỏi; hỗ trợ một và nhiều đáp án.
- 5 bộ Form 1 riêng trong Thi thử, mỗi bộ 60/70 câu và 120 phút. Có nút thi thử hoặc luyện cả bộ theo thứ tự gốc.
- Thi thử 60/70 câu trong 120 phút, đề ngắn 15 câu trong 30 phút; tự lưu đáp án và hạn chót. Thời gian không dừng khi đóng trang.
- Chấm theo tập đáp án đầy đủ, không chấm điểm một phần. Điểm phần trăm là điểm luyện tập, không quy đổi thành điểm chính thức.
- Ôn câu sai, câu đến hạn, câu đánh dấu; lịch ôn cách quãng đơn giản.
- Bôi đen để dịch, dịch câu hỏi/lời giải, lưu bản dịch và ôn từ vựng.
- Nút **Giúp tôi hiểu câu này** mở sau khi chọn đủ đáp án trong luyện tập, ôn tập và thi thử; cũng có khi xem lại kết quả. Nội dung gồm nguyên lý, cách áp dụng vào câu hiện tại và điểm dễ nhầm. Không tự mở hoặc gọi dịch khi người học chưa bấm nút.
- Từ điển có sẵn hoạt động offline. Đoạn khác gọi API MyMemory qua máy chủ; có giới hạn sử dụng do nhà cung cấp. Lỗi hoặc hết hạn mức được thông báo, không thay thế bằng bản dịch giả. Nội dung đã dịch được lưu ở trình duyệt.
- PWA có manifest và service worker để dùng lại dữ liệu đã tải; lần mở đầu và bản dịch mới cần mạng. Cài đặt trên iPhone qua Safari > Chia sẻ > Thêm vào màn hình chính.

549 câu được nguồn khai báo theo blueprint mới; 500 câu từ hai nguồn bổ sung bám Exam Guide v1.0 tháng 7/2026, được gắn `legacy` và hiển thị cảnh báo khi học. 340 câu từ JSON được gắn `unverified`: ngày thu thập 11/12/2026 không phải khai báo phiên bản đề. Không suy ra phiên bản nội dung từ ngày tải snapshot. `current-source` chỉ phản ánh tuyên bố phiên bản của nguồn, không có nghĩa từng câu đã được kiểm chứng độc lập. Một lỗi đánh dấu đáp án đã được đính chính bằng lời giải Markdown gốc; metadata nằm trong catalog.

Đề trộn ưu tiên trọng số chủ đề. Nếu chủ đề thiếu câu, ứng dụng bù từ phần còn lại; độ bao phủ hiển thị trước khi làm. Câu có thể trùng với bài luyện trước, chưa có bộ giữ riêng để đánh giá độc lập. Đề CCAR-F là đề luyện trộn, chưa tái tạo chính xác cấu trúc 4 tình huống của kỳ thi chính thức.

## Giải thích theo từng câu

Nút hỗ trợ không chấm bài hay thay đáp án đã chọn. Mở trong một bài đang làm sẽ đánh dấu `assisted`, kể cả thi thử; đồng hồ thi không dừng. Đọc giải thích sau khi nộp không thay đổi dấu hỗ trợ của kết quả đã lưu.

`lib/question-help.ts` tách phần giải thích đúng khỏi các giải thích phương án sai theo định dạng từng nguồn, giữ đầy đủ tập đáp án của câu nhiều lựa chọn. Mỗi mục có một nội dung gốc tiếng Anh rút từ đáp án và lời giải của chính câu đó. Bản tiếng Việt dịch đúng các mục này, cùng thứ tự; không chèn ghi chú riêng theo từ khóa hay category. Chỉ hiển thị mục giải thích phương án sai riêng khi nguồn có phần tương ứng. Đây là nội dung rút từ dữ liệu hiện có, không phải lời giải mới sinh bởi Gemini hay một API LLM.

Bản tiếng Việt dùng tuyến dịch MyMemory hiện có khi người học mở phần hỗ trợ. Cache theo đúng nội dung tiếng Anh lưu tối đa 200 đoạn trong trình duyệt; lỗi mạng/hạn mức giữ bản tiếng Anh, có nút thử lại. Các bản dịch đã lưu dùng được khi mất mạng. Nhãn phiên bản cũ/chưa xác minh của nguồn vẫn được giữ.

## Cập nhật ngân hàng

Từ thư mục `claude-study/web`:

```sh
node scripts/import-content.mjs
npm run sync:content
```

Importer mặc định dùng snapshot cục bộ. `--refresh` lấy snapshot mới từ GitHub rồi chuẩn hóa. Kiểm tra `content/catalog.json` và các thay đổi đáp án trước khi phát hành. Giữ source notice trong `content/source-notices` và `public/source-notices`.

Nhập lại tệp JSON người dùng sau khi chỉnh sửa, vẫn từ thư mục `claude-study/web`:

```sh
node scripts/import-content.mjs --user-file ../../claude-340-cau-hoi-dap-an-giai-thich.json
npm run sync:content
```

Tệp được kiểm tra trước khi lưu snapshot trong `content/source-data/team-json-ai-certificates`. Những lần import thông thường tiếp theo giữ nguồn này, không cần tải lại hay truyền lại đường dẫn. Không sửa tệp người dùng gốc. `content/user-import-report.json` ghi số lượng theo chứng chỉ, kiểm tra đáp án/lời giải, dấu vân tay tệp và kết quả đối chiếu trùng. Kiểm tra cấu trúc không thay thế việc đối chiếu tính đúng kỹ thuật với docs.

## Kiểm tra và build

```sh
npm test
npx tsc --noEmit
npm run test:e2e
npm run probe
npm run build
```

E2E dùng Google Chrome đã cài và máy chủ dev ở cổng 4173. Probe gọi dịch thật; E2E kiểm tra thao tác chọn chữ bằng phản hồi cố định để tránh phụ thuộc hạn mức dịch.

Ứng dụng dùng React/Vinext. `.openai/hosting.json` giữ ID Site để có thể phát hành bản riêng tư qua Sites. Không đưa khóa API hoặc dữ liệu tiến độ cá nhân vào repository.

## Kiểm tra trùng và giữ tiến độ

`content/deduplication-report.json` ghi số câu trước/sau nhập, các ID được gộp, cặp gần giống và câu tạm giữ. Sau đợt nhập JSON: 1.399 câu đầu vào, 10 câu diễn đạt lại đã gộp từ đợt trước, 1 cặp giữ riêng do khác ràng buộc, không còn cặp chờ duyệt. Không phát hiện trùng mới trong 340 câu người dùng cung cấp bằng bộ kiểm tra hiện có.

- So sánh nội dung câu và tập lựa chọn, bỏ qua thứ tự đáp án và định dạng Markdown; giữ nguyên số, phủ định, toán tử và chữ hoa/thường trong code.
- Tìm gần giống bằng từ và cặp từ trong câu cùng các lựa chọn. Đây là bộ phát hiện ứng viên, không chứng minh mọi diễn đạt đồng nghĩa đều được tìm thấy. Câu chỉ cùng chủ đề hoặc cùng bối cảnh không tự động bị gộp.
- Cặp gần giống chưa được duyệt không đưa vào ngân hàng. Đọc `content/duplicate-review.json` để có đầy đủ ngữ cảnh; quyết định có hash nội dung và đáp án nằm ở `content/duplicate-decisions.json`. Nội dung thay đổi sẽ yêu cầu rà soát lại.
- Khi gộp, giữ liên kết các nguồn/bộ đề và ánh xạ chữ đáp án. Tiến độ và bài đang làm được chuyển sang ID giữ lại. Lịch sử vẫn hiển thị đúng câu và đáp án gốc từ `catalog.retiredQuestions`; các câu này không tham gia đề mới.
- Đáp án mâu thuẫn được ghi trong báo cáo và giữ ngoài ngân hàng, không ghi đè đáp án hiện có.

`content/external-resources.json` ghi các liên kết ngoài và tình trạng nhập. AI Certificates đã có snapshot do người dùng cung cấp; các bộ khác vẫn liên kết tới nguồn. Không tự gán giấy phép nguồn mở cho JSON người dùng. Certprep không tải được trong môi trường này.

Hai bộ nội dung bổ sung giữ giấy phép CC BY 4.0 (codedevloper) và CC BY-SA 4.0 (Alexio Cassani); phần chuyển đổi dữ liệu Alexio cũng theo CC BY-SA 4.0. Bản nguồn, thông tin tác giả và thay đổi định dạng đi kèm mỗi câu và source notice. Không chạy mã từ repository nguồn khi nhập.
