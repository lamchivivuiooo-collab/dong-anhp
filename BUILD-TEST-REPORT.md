# Báo cáo build & kiểm thử — Dong Anh Driving Simulator v1.0.0

Ngày build: 2026-12-18
Môi trường: Linux sandbox — Node v24.23.0, npm 11.21.3, TypeScript 5.6, Vite 5.4.21, Python 3.12 (OpenCV 4.13, PIL 11.3, numpy 2.1)

## 1. Pipeline dữ liệu (đã chạy thực tế trong môi trường phát triển)

| Bước | Kết quả |
|---|---|
| Cắt UI Apple Maps (status bar, search bar, nút 3D/la bàn, pill 17°) | 5/5 ảnh |
| Vá lớp phủ bằng inpaint (chấm định vị xanh, đường đỏ cấm qua) | OK |
| Lấy dữ liệu OSM qua Overpass (mirror maps.mail.ru / private.coffee — overpass-api.de bị chặn mạng) | 2.941 đường, 374 building, 220 water, 62 POI |
| Căn chỉnh địa lý (georeference) | Mốc: vòm Nhà thi đấu Đông Anh (building=stadium OSM, R=51.2 m). Tỷ lệ **0.3486 m/px**. Chạy chuỗi template-match đa tỷ lệ giữa 5 ảnh (score 0.90–0.99) |
| Kiểm chứng độc lập | Correlation toàn vùng chồng lấn giữa các cặp ảnh: sai số ≤ 5 m; blend 50/50 hai ảnh không thấy ghosting |
| Ghép mosaic + feathering vùng chồng, tô vùng trống màu cỏ tối | Footprint 847 × 1372 m |
| Va chạm nhà | 372 OSM (chỉ giữ 7 do OSM lệch so với ảnh) + **342 phát hiện mái đỏ từ ảnh** = 349 polygon nhà khớp ảnh |
| Va chạm nước | 2 ao OSM hợp lệ + **103 ao/kênh nhận diện từ ảnh** = 105 polygon |
| Tile 3 mức zoom | L0 608×985 (1 tile), L1 1215×1969 (2), L2 2430×3937 (8) — 11 JPEG, ~2.1 MB |

## 2. Build production

```
npm run build  →  ✓ built in ~1.4s
dist/game.js   818.9 kB (gzip 152 kB — dữ liệu bản đồ inline)
dist/index.html, index.css, sw.js, manifest.webmanifest, icons/, 11 tile map
Tổng dist: 2.9 MB — KHÔNG có thư mục con bắt buộc (phẳng, dễ upload từ iPhone)
```

- TypeScript strict: pass (0 lỗi `tsc`).
- Đường dẫn tương đối `./` — đã test chạy tại `http://…/ten-repo/` (mô phỏng GitHub Pages project site): hoạt động, 0 lỗi.
- ZIP `dong-anh-driving-simulator.zip` (4.3 MB, 83 file): giải nén kiểm tra — toàn bộ file quan trọng có mặt, `unzip -t` không lỗi, và bản build lấy **từ ZIP đã giải nén** được smoke-test chạy thật trên trình duyệt.

## 3. Kiểm thử trên trình duyệt headless (agent-browser + Chromium)

| Kịch bản | Kết quả |
|---|---|
| Mở trang, console/JS errors | 0 lỗi |
| Menu → PLAY, loading tile quanh spawn | OK |
| Giữ phím W → xe tăng tốc, đồng hồ km/h tăng (24–29 km/h) | OK |
| Đánh lái D → góc xe quay đúng chiều | OK |
| Phanh S → dừng rồi lùi (tốc độ âm) | OK |
| Nút cảm ứng ga (pointer down giữ 2s) → `.active` + xe chạy; nhả → giảm tốc | OK |
| Zoom nút +/−, reset zoom, pinch (touch events), wheel chuột | OK |
| Đổi camera CAM / phím C (3 chế độ) | OK |
| RST đưa xe về giữa đường gần nhất | OK |
| Pause/resume overlay | OK |
| Va chạm: đặt xe vào giữa tòa nhà 3121 m² → physics đẩy ra dần dần | OK |
| Service Worker: offline reload → game vẫn chạy (cache shell + tile) | OK |
| iPhone 14 emulation (390×844, dpr 3): layout dọc, nút vừa màn hình, safe-area | OK |
| Landscape 844×390: top bar + cụm nút đều ổn | OK |
| Chạy tại subpath `/ten-repo/` (GitHub Pages) | OK |
| rAF | 61 fps (headless) |

## 4. Những gì KHÔNG thể kiểm thử trong môi trường này

- iPhone thật (không có thiết bị): đã mô phỏng viewport/touch/safe-area qua Chromium device emulation; cần thử 1 lần trên iPhone thật.
- Hiệu năng GPU thật của iPhone (canvas 2D drawImage ~10 lần/frame — dự kiến ổn với iPhone 8 trở lên).
- tiếng động cơ qua loa (WebAudio đã test code-path, chưa có thiết bị ra tiếng).

## 5. Giới hạn dữ liệu (đã ghi trong README)

- Độ nét bản đồ bị giới hạn bởi ảnh nguồn 0.35 m/px (zoom gần nhất hơi mờ).
- Nhà có mái không đỏ (tôn xám/xanh) có thể chưa có va chạm.
- Nhãn POI động lấy từ OSM (62 điểm); phần nhãn còn lại là nhãn gốc trong ảnh Apple Maps.
