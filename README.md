# PawScan Studio — Camera

## Đặt ảnh mẫu

Đặt ảnh mặt bạn tên `reference.webp` cạnh `index.html`. Ảnh cần có đúng một khuôn mặt rõ, nhìn gần thẳng và đủ sáng. Dùng ảnh WebP thực sự. Website tự đọc ảnh này khi mở trang, không có bước chọn ảnh trên giao diện.

**Lưu ý:** Nếu repository công khai, mọi người có thể tải ảnh mẫu. Chỉ đưa ảnh của bạn lên khi bạn chấp nhận điều đó.

## Sử dụng

- Bật camera và chọn camera trước hoặc sau. Trình duyệt chọn camera phù hợp với tùy chọn thiết bị; máy chỉ có một camera có thể dùng cùng một thiết bị cho cả hai lựa chọn.
- Bật/tắt **Soi gương camera trước** để xem hình quen thuộc như gương. Video từ file giữ nguyên chiều.
- Chọn video để quét file trên máy. Camera cần HTTPS hoặc localhost.
- Trên điện thoại, website dùng kích thước quét nhỏ hơn. Nếu xử lý đồ họa lỗi, ứng dụng thử chế độ CPU tương thích, có thể chậm hơn.
- Mặt khớp ảnh mẫu hiện **Con Người**. Mặt không khớp hiện **Con Chó** theo quy ước. Mô hình có thể nhận nhầm và bỏ sót mặt.

## GitHub Pages

Đưa toàn bộ tệp và hai thư mục `models`, `vendor` lên thư mục gốc repository cùng `reference.webp`. Trong Settings → Pages, chọn Deploy from a branch, main, /(root). Thư viện và mô hình được phục vụ trực tiếp từ website.

Thư viện face-api.js dùng giấy phép MIT trong `vendor/LICENSE-face-api.txt`. Mô hình lấy từ dự án justadudewhohacks/face-api.js.

Nếu camera không mở, kiểm tra quyền camera của trang trong trình duyệt và thử mở trực tiếp bằng Chrome hoặc Safari. Nếu tải thất bại, nút **Thử tải lại** sẽ xuất hiện.

Ảnh và video được xử lý trong trình duyệt. Hình 3D là mô phỏng từ ảnh 2D. Không dùng kết quả để xác thực danh tính.

## Chạy tại máy

```sh
python -m http.server 8000
```

Mở http://localhost:8000 .
