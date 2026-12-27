# PawScan Studio — Camera và kính ảo

## Đặt ảnh mẫu

Đặt ảnh mặt bạn tên `reference.webp` cạnh `index.html`. Ảnh cần có đúng một khuôn mặt rõ, nhìn gần thẳng và đủ sáng. Dùng ảnh WebP thực sự. Website tự đọc ảnh này khi mở trang, không có bước chọn ảnh trên giao diện.

**Lưu ý:** Nếu repository công khai, mọi người có thể tải ảnh mẫu. Chỉ đưa ảnh của bạn lên khi bạn chấp nhận điều đó.

## Sử dụng

- Bật camera và chọn camera trước hoặc sau. Trình duyệt chọn camera phù hợp với tùy chọn thiết bị; máy chỉ có một camera có thể dùng cùng một thiết bị cho cả hai lựa chọn.
- Bật/tắt **Soi gương camera trước** để xem hình quen thuộc như gương. Video từ file giữ nguyên chiều.
- Bật/tắt **Kính ảo** để vẽ kính theo vị trí mắt.
- Chọn video để quét file trên máy. Camera cần HTTPS hoặc localhost.
- Mặt khớp ảnh mẫu hiện **Con Người**. Mặt không khớp hiện **Con Chó** theo quy ước. Mô hình có thể nhận nhầm và bỏ sót mặt.

## GitHub Pages

Đưa các tệp trong thư mục này và `reference.webp` lên thư mục gốc repository. Trong Settings → Pages, chọn Deploy from a branch, main, /(root). Mô hình và thư viện tải từ jsDelivr, vì vậy cần Internet.

Ảnh và video được xử lý trong trình duyệt. Hình 3D là mô phỏng từ ảnh 2D. Không dùng kết quả để xác thực danh tính.

## Chạy tại máy

```sh
python -m http.server 8000
```

Mở http://localhost:8000 .
