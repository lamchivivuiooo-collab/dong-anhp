# Dong Anh Destruction Sandbox

Sandbox mô phỏng phá hủy 2D góc nhìn từ trên cao khu vực **Uy Nỗ – Chợ Tó – Cổ Loa – Đông Anh, Hà Nội**, dùng chính 5 ảnh Apple Maps do người dùng cung cấp làm nền bản đồ, dữ liệu đường/nhà/ao hồ từ OpenStreetMap. Từ v1.2.0 **không còn lái xe**: bạn tự do di chuyển góc nhìn trên bản đồ, chạm vào vị trí bất kỳ để thả bom, xem bản đồ bị phá hủy, theo dõi dân số và KHÔI PHỤC THẾ GIỚI để chơi lại. Chơi trực tiếp trên **iPhone (Safari)** hoặc máy tính, **không cần cài đặt gì**.

> Bản đồ nền là ảnh chụp Apple Maps do người dùng tự cung cấp (chỉ dùng cho mục đích cá nhân, phi thương mại). Dữ liệu đường, nhà, ao hồ: © OpenStreetMap contributors (ODbL).
>
> Mọi bom, vụ nổ và thương vong trong game là **cơ chế mô phỏng hư cấu** cho sandbox giải trí — không liên hệ thực tế.

---

## Tính năng (v1.2.0 — bỏ lái xe, sandbox thuần)

### Điều khiển tự do kiểu mô phỏng từ trên cao
- **Kéo một ngón** (hoặc giữ chuột trái / phím WASD + mũi tên) để di chuyển góc nhìn — mượt, có quán tính nhẹ khi thả tay, không giật.
- **Hai ngón thu/phóng** (pinch) neo theo điểm giữa hai ngón; máy tính zoom bằng con lăn (neo theo con trỏ) hoặc nút **+/−**.
- Camera luôn giới hạn trong bản đồ, không trôi ra ngoài vùng ảnh.
- **Chặn triệt để zoom của trình duyệt** trên iOS Safari (gesturestart + touchmove non-passive + chặn double-tap) — pinch nhiều ngón không còn làm phóng to cả trang web; zoom bản đồ trong game vẫn hoạt động bình thường.

### Thả bom trực tiếp lên bản đồ
- **5 loại bom** tiếng Việt: Bom Nhỏ (26 m) / Bom Trung (44 m) / Bom Nặng (70 m) / Bom Siêu Lớn (105 m) / **Bom Hạt Nhân** (250 m, mây hình nấm, lóe trắng toàn màn hình). Mỗi loại có màu vụ nổ, âm rít khi rơi và phạm vi riêng.
- **Điện thoại: chạm vào bản đồ** = bom rơi từ trời xuống đúng điểm đó. **Máy tính: click chuột**. Toạ độ thế giới được quy đổi chính xác từ màn hình theo camera + zoom.
- Dấu mục tiêu trên mặt đất: vòng bán kính phá hủy + vòng đếm ngược + tâm ngắm nhấp nháy; bom có bóng đổ, vệt khói khi rơi, tiếng rít tăng dần.
- Kéo camera / chạm vào nút giao diện KHÔNG kích hoạt thả bom (chỉ chạm ngắn nguyên vẹn trên bản đồ mới thả).
- Badge **BOM ĐANG RƠI…** + thông báo khi chọn mục tiêu và khi vụ nổ xảy ra.

### Vụ nổ & phá hủy nhiều lớp
- Lóe sáng → cầu lửa nhiều cụm gồ ghề → sóng xung kích (vòng không khí + vòng bụi) → bụi tung tóe → mảnh vỡ + tàn lửa văng theo vật lý → rung camera theo sức nổ.
- Sau nổ: đốm lửa lay lắt quanh miệng hố, khói đen bốc thành cột rồi tan dần tự nhiên; hạt nhân tạo **mây hình nấm**.
- Nhà gần tâm → **đống đổ nát**; nhà rìa vùng nổ → **hư hại** (tối màu + vết nứt); vết cháy/sẹo đất in hẳn xuống nền; số công trình bị phá đếm realtime. Ảnh vệ tinh gốc không bao giờ bị thay đổi.

### Dân số & khôi phục
- 2.000 NPC đi bộ dọc đường (ưu tiên khu dân cư), **bỏ chạy khi bom rơi xuống gần**, thiệt mạng theo khoảng cách; thống kê **TỔNG DÂN SỐ / CÒN SỐNG / ĐÃ TỬ VONG / BOM ĐÃ THẢ / CÔNG TRÌNH ĐÃ PHÁ HỦY** cập nhật realtime, mỗi người chỉ đếm chết đúng một lần, không hồi sinh.
- Nút **KHÔI PHỤC THẾ GIỚI** (có hộp xác nhận): khôi phục công trình, NPC, xóa mảnh vỡ/khói/vết cháy, đặt lại toàn bộ số liệu — bản đồ nền giữ nguyên.
- Hiệu năng: spatial grid, object pooling (mảnh vỡ/khói/bụi/lửa/tàn lửa), LOD theo zoom, culling NPC; toàn bộ giao diện tiếng Việt.
- PWA: cài lên màn hình chính, chạy offline, tự thông báo khi có phiên bản mới. Điểm kiểm tra: màn hình chính hiển thị **"Phiên bản 1.2.0 — Destruction Sandbox (không lái xe)"**.

## Cách chơi

1. Mở trang web → bấm **CHƠI**.
2. Điện thoại: một ngón **kéo** để di chuyển, **hai ngón** thu/phóng, **chạm vào bản đồ** để thả bom tại điểm đó.
3. Máy tính: kéo chuột hoặc **WASD/mũi tên** để di chuyển, **con lăn** thu/phóng, **click trái** để thả bom.
4. Nhấn chip **Bom Nhỏ** góc trái dưới (hoặc phím **B**) để mở bảng chọn bom; phím **1–5** chọn nhanh.
5. Nút **KHÔI PHỤC THẾ GIỚI** góc phải dưới (hoặc trong menu Tạm dừng **P**) để khôi phục thế giới.

---

## Cách chơi

1. Mở trang web → bấm **PLAY**.
2. Trên điện thoại: giữ nút **▲** để tăng tốc, **▼** phanh (giữ khi dừng = lùi), **◀ ▶** đánh lái, **P** phanh tay (drift).
3. Trên máy tính: **W/S** ga/phanh-lùi, **A/D** lái, **Space** phanh tay, **Shift** tăng tốc.
4. Nút **RST** đưa xe về đúng giữa đường gần nhất nếu "kẹt".
5. **BOM** (phím **B**): mở bảng chọn 5 loại bom; **THẢ** (phím **F**/Enter) thả bom từ xe; phím **1–5** chọn nhanh.
6. Click chuột / nhấn giữ lên bản đồ để thả bom vào điểm mục tiêu bất kỳ.
7. **RESET WORLD** ở bảng bom hoặc menu Tạm dừng (P) để khôi phục thế giới.

---

## Đưa lên GitHub Pages bằng CHỈ iPhone (không cần máy tính)

Bạn chỉ cần Safari + app GitHub (hoặc github.com trên Safari).

> ⚠️ **Quan trọng — lý do game từng bị vỡ giao diện (chữ serif, nút không bấm được):**
> GitHub Pages chạy **thư mục gốc** của repo. File `index.html` ở gốc phải là bản đã build,
> KHÔNG phải bản nguồn (bản nguồn nạp `src/main.ts` — TypeScript mà trình duyệt không chạy được,
> nên CSS + JS đều không tải, mọi nút chết). Trong repo này:
> - `index.html` (gốc) = trang chủ, **tự chuyển vào `dist/`** — đây là file đang được Pages phục vụ.
> - `src/index.html` = giao diện game, là entry cho `npm run build` (máy tính mới cần).
> - `dist/` = bản build hoàn chỉnh, chạy trực tiếp.
>
> Nếu bạn từng tải **toàn bộ** dự án lên repo (gồm cả `src/`, `public/`, `package.json`) và mở trang
> thấy chữ như mặc định + mọi nút không tác dụng — chỉ cần **ghi đè file `index.html` ở gốc**
> bằng file `index.html` trong ZIP sửa lỗi này, trang sẽ tự vào `dist/` và chạy đúng.

### Cách A — Không cần build (khuyên dùng)

Trong ZIP đã có sẵn thư mục **`dist/`** chứa bản build hoàn chỉnh. Bạn cần đưa **toàn bộ file bên trong `dist/`** lên repository, **và** file `index.html` (trang chủ, nằm ở gốc ZIP) lên gốc repo.

1. **Tải ZIP** về iPhone (Files app tự giải nén thành thư mục `dong-anh-driving-simulator`).
2. **Tạo repository** trên github.com (Safari):
   - Đăng nhập → nút **+** (góc trên phải) → **New repository**.
   - Đặt tên bất kỳ, ví dụ `dong-anh-driving-simulator`, để **Public**, bấm **Create repository**.
3. **Upload file**:
   - Trong trang repository, bấm **Add file → Upload files**.
   - Tải lên **file `index.html` ở gốc** ZIP (trang chủ tự chuyển vào dist).
   - Mở Files app, vào thư mục đã giải nén → vào **`dist/`**.
   - Chọn **tất cả file và thư mục bên trong dist** (`index.html`, `game.js`, `index.css`, các file `map*.jpg`, `sw.js`, `manifest.webmanifest`, thư mục `icons`) và upload.
     - Lưu ý: upload **nội dung bên trong** `dist/`, không upload chính thư mục `dist`.
   - Bấm **Commit changes**.
4. **Bật GitHub Pages**:
   - Vào **Settings** (trong repo) → **Pages** (mục bên trái).
   - Mục **Build and deployment → Source** chọn **Deploy from a branch**.
   - Mục **Branch** chọn **main** (hoặc `master`) và thư mục **/(root)** → **Save**.
5. Chờ 1–3 phút, reload trang Pages → thấy dòng xanh **"Your site is live at …"**.
6. Mở link trên Safari (dạng `https://<tên-đăng-nhập>.github.io/<tên-repo>/`) → game chạy.
7. **Thêm vào màn hình chính**: nút Share → **Add to Home Screen** → game sẽ mở full-screen như app thật (standalone), chơi được cả khi offline.

> ✅ **Cách xác nhận trang đã nhận bản mới (v1.2.0):**
> 1. Màn hình chính phải có dòng **"Phiên bản 1.2.0 — Destruction Sandbox (không lái xe)"** ở dưới cùng. Không thấy = vẫn đang chạy bản cũ.
> 2. Trong game phải có chip **Bom Nhỏ** góc trái dưới + nút **KHÔI PHỤC THẾ GIỚI** góc phải dưới + bảng **THỐNG KÊ** góc trái trên — không còn nút lái xe.
> 3. Nếu vẫn thấy bản cũ: đợi ~1 phút (Pages cache 10 phút), hoặc thoát hết tab Safari / xóa icon
>    PWA rồi mở lại — Service Worker bản mới (dads-v1.1.0) sẽ tự kích hoạt và tải lại trang.
> 4. Cách dứt điểm 100%: mở link kèm `?v=3` vào cuối, ví dụ
>    `https://<user>.github.io/<repo>/dist/?v=3` — URL mới không bị cache nào giữ lại.

### Cách B — Có build tự động bằng GitHub Actions

Nếu bạn upload **toàn bộ** nội dung ZIP (gồm cả `src/`, `package.json`, `.github/workflows/deploy.yml`) thì repository đã có sẵn workflow `.github/workflows/deploy.yml`:

1. Upload toàn bộ file/thư mục trong ZIP lên repo (giống bước 3 ở trên, nhưng chọn **tất cả**).
2. Vào **Settings → Pages → Build and deployment → Source** chọn **GitHub Actions**.
3. Mỗi lần push code mới, Actions tự build và deploy. Xem tiến trình ở tab **Actions**.

### Cập nhật game về sau (không cần tạo repo mới)

Khi cập nhật, hãy tăng **cả hai** "chốt phiên bản" để mọi máy chắn chắn nhận bản mới (upload xong ≠ máy người chơi thấy bản mới — Safari còn giữ bản cũ trong cache):

- **`index.html` ở gốc repo**: đổi `?v=2` thành `?v=3` (xuất hiện 3 chỗ trong file đó). Đổi query = URL khác = Safari buộc tải trang mới, không trả bản cũ trong cache.
- **`public/sw.js` và `dist/sw.js`**: tăng `VERSION` (ví dụ `dads-v1.2.0`). Service worker sẽ cài bản mới, tự kích hoạt, tự reload trang và xóa cache cũ — người chơi có thể thấy toast "Có phiên bản mới" rồi trang tự chuyển sang bản mới trong vài giây.

Cách up: vào repo → Add file → Upload files → chọn các file mới (giữ nguyên tên file cũ để ghi đè, up vào **đúng thư mục tương ứng** — ví dụ `game.js` vào `dist/`) → Commit. Xác nhận đã nhận bản mới: mở lại trang, nhìn địa chỉ có `dist/?v=4`, và trong game mở **Tạm dừng → Cài đặt** xem dòng **Phiên bản**.

> Lưu ý: GitHub Pages mất ~1 phút để cập nhật. Nếu game vẫn cũ, tắt mở lại Safari hoặc xóa cache trang (Settings Safari → Advanced → Website Data).

---

## Chạy source code (máy tính, không bắt buộc)

```bash
npm install
npm run dev      # chạy thử tại http://localhost:5173
npm run build    # xuất bản build vào dist/
npm run preview  # chạy thử bản build
```

## Cấu trúc dự án

```
├── index.html              # TRANG CHỦ repo (Pages phục vụ file này) — tự chuyển vào ./dist/
├── package.json            # Vite + TypeScript
├── tsconfig.json
├── vite.config.ts          # base './' + output phẳng + entry = src/index.html
├── public/                 # tài nguyên tĩnh (copy nguyên vào dist khi build)
│   ├── sw.js               # service worker (offline + cập nhật)
│   ├── manifest.webmanifest
│   ├── icons/              # icon PWA 192/512/maskable/apple-touch
│   └── map*.jpg            # 11 tile bản đồ 3 mức zoom (tổng ~2 MB)
├── src/
│   ├── index.html          # HTML giao diện game (menu, HUD, bảng bom, pause, settings) — entry build
│   ├── main.ts             # điều phối chính (camera tự do + chọn mục tiêu + thả bom)
│   ├── styles.css
│   ├── data.ts             # nạp dữ liệu bản đồ (inline vào bundle)
│   ├── data/gamedata.json  # roads/obstacles/labels/tiles (từ pipeline Python)
│   ├── core/               # loop, input (bàn phím), camera tự do pan/pinch
│   ├── weapons/            # bom, hiệu ứng nổ, phá hủy môi trường
│   ├── npc/                # dân số mô phỏng
│   ├── ui/                 # bảng chọn bom + HUD thống kê
│   ├── world/              # tiles, labels (skidmarks/vehicle/physics giữ làm tham khảo, không dùng)
│   ├── audio/              # âm thanh hiệu ứng WebAudio
│   └── pwa/                # đăng ký service worker
├── dist/                   # BẢN BUILD SẴN SÀNG (Pages chạy nội dung này qua trang chủ)
├── tools/                  # pipeline Python xử lý ảnh + dữ liệu (tham khảo)
└── .github/workflows/deploy.yml
```

## Giới hạn đã ghi nhận (minh bạch)

- Độ phân giải nền bản đồ giới hạn bởi ảnh gốc (0,35 m/px). Zoom gần nhất sẽ hơi mờ — đây là giới hạn nguồn ảnh, không phải lỗi.
- Nhà ở được phát hiện tự động từ **mái đỏ** trên ảnh + OSM; nhà có mái màu khác (tôn xám/xanh) có thể chưa có va chạm.
- Toàn bộ game là 2D thuần (Canvas 2D), không dùng WebGL/3D.
- Cây cối trên ảnh vệ tinh không có dữ liệu vector riêng nên chưa tham gia hệ thống phá hủy (chỉ nhà từ OSM + phát hiện mái đỏ bị phá).
- Không có thiết bị iPhone thật trong môi trường phát triển — đã kiểm thử bằng trình duyệt mô phỏng iPhone (viewport, touch, safe area). Trên iPhone thật nếu gặp vấn đề hiển thị, vui lòng phản hồi kèm ảnh chụp.

## Bản quyền

- Dữ liệu đường/nhà/ao hồ: © **OpenStreetMap contributors**, giấy phép ODbL — bắt buộc ghi nhận nguồn (đã có trong game và file này).
- Ảnh nền bản đồ: 5 ảnh chụp Apple Maps do người dùng cung cấp — dùng cho dự án cá nhân, phi thương mại; bản quyền ảnh thuộc Apple Inc.
- Code của dự án: MIT.
