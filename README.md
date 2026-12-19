# Dong Anh Destruction Sandbox

Sandbox phá hủy 2D góc nhìn từ trên xuống (top-down) khu vực **Uy Nỗ – Chợ Tó – Cổ Loa – Đông Anh, Hà Nội**, dùng chính 5 ảnh Apple Maps do người dùng cung cấp làm nền bản đồ, dữ liệu đường/nhà/ao hồ từ OpenStreetMap. Lái xe, chọn bom, thả bom, xem bản đồ bị phá hủy, theo dõi dân số và RESET WORLD để chơi lại. Chơi trực tiếp trên **iPhone (Safari)** hoặc máy tính, **không cần cài đặt gì**.

> Bản đồ nền là ảnh chụp Apple Maps do người dùng tự cung cấp (chỉ dùng cho mục đích cá nhân, phi thương mại). Dữ liệu đường, nhà, ao hồ: © OpenStreetMap contributors (ODbL).
>
> Mọi bom, vụ nổ và thương vong trong game là **cơ chế mô phỏng hư cấu** cho sandbox giải trí — không liên hệ thực tế.

---

## Tính năng

### Lái xe (giữ nguyên từ bản gốc)
- Bản đồ thật khu vực Uy Nỗ – Chợ Tó – Thượng Oai – Cổ Loa (diện tích ~0,85 × 1,37 km), ghép từ 5 ảnh đã căn chỉnh địa lý (sai số ≤ 5 m).
- 3 mức độ phân giải tile, tải lười (lazy load), cache offline đầy đủ.
- Vật lý xe: tăng tốc, giảm tốc, phanh, lùi, phanh tay, đánh lái / drift, quán tính, ma sát, va chạm.
- Va chạm với **nhà, ao hồ, tường rào** — nhà được trích xuất từ ảnh (mái đỏ) + dữ liệu OSM, ao hồ từ OSM + nhận diện ảnh.
- Camera bám xe mượt, nhìn trước hướng xe, 3 chế độ camera (nút **CAM** / phím **C**).
- Zoom: hai ngón tay (pinch), chuột, nút +/−, nút reset zoom.
- Nhãn thông minh theo mức zoom: tên vùng (UY NỖ, THƯỢNG OAI…), tên đường, địa điểm.
- Đồng hồ tốc độ km/h, âm thanh động cơ/rít lốp/va chạm tổng hợp (WebAudio, không cần file).
- PWA đầy đủ: cài lên màn hình chính, chạy offline, tự thông báo khi có phiên bản mới.
- Hỗ trợ cả chiều dọc và ngang, safe area (tai thỏ / Dynamic Island).

### Destruction Sandbox (mới v1.1.0)
- **5 loại bom**: Small (26 m) / Medium (44 m) / Heavy (70 m) / Massive (105 m) / **Nuclear Simulation** (250 m, cột khói hình nấm, lóe trắng toàn màn hình).
- **Thả bom từ xe**: bom rơi từ mũi xe, kế thừa vận tốc để luôn nổ TRƯỚC xe; có bóng đổ, độ cao, vệt gió, tiếng rít khi rơi.
- **Đánh dấu mục tiêu**: máy tính **click chuột** lên bản đồ, điện thoại **nhấn giữ ~0,5 s** lên bản đồ = bom rơi từ trời xuống điểm đó.
- **Vụ nổ nhiều lớp**: lóe sáng → cầu lửa → sóng xung kích → mảnh vỡ văng theo vật lý → khói đen dày bốc lên rồi tan; rung camera theo sức nổ; âm thanh tổng hợp riêng cho rơi / chạm / nổ / đổ vỡ / lửa.
- **Phá hủy bản đồ thật**: nhà trong vùng nổ thành đống đổ nát (xe không lái xuyên qua được), vết cháy/sẹo đất in hẳn xuống nền, số công trình bị phá đếm realtime.
- **Dân số mô phỏng**: 2.000 NPC đi bộ dọc các tuyến đường (ưu tiên khu dân cư, tụm theo cụm đông), bỏ chạy hoảng loạn khi gần nổ, thiệt mạng theo khoảng cách; thống kê **TOTAL / ALIVE / DEAD** cập nhật realtime, mỗi người chỉ đếm chết đúng một lần, không hồi sinh.
- **RESET WORLD**: khôi phục toàn bộ nhà cửa, vết cháy, khói, mảnh vỡ, dân số và thống kê về trạng thái ban đầu (có hộp xác nhận); bản đồ nền gốc không bao giờ bị thay đổi.
- **Hiệu năng**: spatial grid cho nhà, object pooling cho hạt/mảnh vỡ/khói, LOD + culling cho NPC — 60 fps với 2.000 NPC (đo thực tế).
- Điểm kiểm tra phiên bản: màn hình chính hiển thị **“Phiên bản 1.1.0 — Destruction Sandbox”** — nhìn là biết trang đang chạy bản mới.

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

> ✅ **Cách xác nhận trang đã nhận bản mới (v1.1.0 DESTRUCTION SANDBOX):**
> 1. Màn hình chính của game phải có chữ **"DESTRUCTION SANDBOX"** dưới tiêu đề DONG ANH và dòng
>    **"Phiên bản 1.1.0 — Destruction Sandbox"** ở dưới cùng. Không thấy = vẫn đang chạy bản cũ.
> 2. Trong game phải có nút **💣 BOM** và **THẢ SMALL** ở góc trái dưới + bảng **POPULATION** góc trái trên.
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
- **`public/sw.js` và `dist/sw.js`**: tăng `VERSION` (ví dụ `dads-v1.0.3`). Service worker sẽ cài bản mới, tự kích hoạt, tự reload trang và xóa cache cũ — người chơi có thể thấy toast "Có phiên bản mới" rồi trang tự chuyển sang bản mới trong vài giây.

Cách up: vào repo → Add file → Upload files → chọn các file mới (giữ nguyên tên file cũ để ghi đè, up vào **đúng thư mục tương ứng** — ví dụ `game.js` vào `dist/`) → Commit. Xác nhận đã nhận bản mới: mở lại trang, nhìn địa chỉ có `dist/?v=3`, và trong game mở **Tạm dừng → Cài đặt** xem dòng **Phiên bản**.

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
│   ├── index.html          # HTML giao diện game (menu, HUD, pause, settings) — entry build
│   ├── main.ts             # điều phối chính
│   ├── styles.css
│   ├── data.ts             # nạp dữ liệu bản đồ (inline vào bundle)
│   ├── data/gamedata.json  # roads/obstacles/labels/tiles (từ pipeline Python)
│   ├── core/               # loop, input, camera
│   ├── vehicle/            # vật lý xe + sprite
│   ├── physics/            # spatial grid + va chạm
│   ├── world/              # tiles, labels, skid marks
│   ├── audio/              # âm thanh WebAudio
│   └── pwa/                # đăng ký service worker
├── dist/                   # BẢN BUILD SẴN SÀNG (Pages chạy nội dung này qua trang chủ)
├── tools/                  # pipeline Python xử lý ảnh + dữ liệu (tham khảo)
└── .github/workflows/deploy.yml
```

## Giới hạn đã ghi nhận (minh bạch)

- Độ phân giải nền bản đồ giới hạn bởi ảnh gốc (0,35 m/px). Zoom gần nhất sẽ hơi mờ — đây là giới hạn nguồn ảnh, không phải lỗi.
- Nhà ở được phát hiện tự động từ **mái đỏ** trên ảnh + OSM; nhà có mái màu khác (tôn xám/xanh) có thể chưa có va chạm.
- Toàn bộ game là 2D thuần (Canvas 2D), không dùng WebGL/3D.
- Không có thiết bị iPhone thật trong môi trường phát triển — đã kiểm thử bằng trình duyệt mô phỏng iPhone (viewport, touch, safe area). Trên iPhone thật nếu gặp vấn đề hiển thị, vui lòng phản hồi kèm ảnh chụp.

## Bản quyền

- Dữ liệu đường/nhà/ao hồ: © **OpenStreetMap contributors**, giấy phép ODbL — bắt buộc ghi nhận nguồn (đã có trong game và file này).
- Ảnh nền bản đồ: 5 ảnh chụp Apple Maps do người dùng cung cấp — dùng cho dự án cá nhân, phi thương mại; bản quyền ảnh thuộc Apple Inc.
- Code của dự án: MIT.
