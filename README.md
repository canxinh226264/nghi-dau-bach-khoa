# Nghỉ đâu Bách Khoa?

Trang web một màn hình giúp sinh viên ĐH Bách khoa Hà Nội tìm chỗ nghỉ trong giờ trống:
**Chọn thời gian trống và nhu cầu — xem ngay chỗ nghỉ gần bạn**, kèm thông tin đã kiểm tra, đường đi nội bộ trong trường và đánh giá thực tế.

## Chạy thử (kèm đăng nhập, SQLite database riêng & Google Places API)

Không cần cài gói npm ngoài (dùng `node:sqlite` có sẵn từ Node.js ≥ 22.5):

```bash
# 1. (Tùy chọn) Tạo file .env từ mẫu và dán GOOGLE_MAPS_API_KEY để lấy đánh giá có sẵn từ Google Maps
copy .env.example .env

# 2. Chạy máy chủ web + API + SQLite database riêng (data/nghidau.db)
node server.js
```

Mở `http://localhost:5173`.
- **Cơ sở dữ liệu riêng**: tự động khởi tạo tại `data/nghidau.db` (SQLite WAL) gồm các bảng `users`, `sessions`, `reviews`, `review_flags`, `crowd_reports`, `google_places_cache` và lưu ảnh đánh giá trong `data/uploads/`.
- **Google Places API (New)**: máy chủ proxy tại `/api/google-place/:placeId` (ẩn API key ở backend, cache 24 giờ trong SQLite để tiết kiệm quota) và `/api/walk-route` (dùng Google Directions chế độ `walking` cho điểm ngoài trường nếu có key, không có thì fallback OSRM foot).
- **Chế độ web tĩnh**: nếu chỉ mở qua `python -m http.server 5173` hoặc Firebase Hosting tĩnh (không chạy `node server.js`), giao diện vẫn hoạt động bình thường với Firebase hoặc `localStorage`.

## Đầu vào → đầu ra

| Đầu vào | Ghi chú |
|---|---|
| Thời gian rảnh (phút) | nút −/+, thanh kéo (debounce 150 ms), chọn nhanh 5'–120' |
| Nhu cầu | Yên tĩnh · Giao tiếp · Đi lại · Làm việc nhỏ · Có đồ ăn · Đồ uống (chọn nhiều) |
| Vị trí hiện tại | mở trang là tự hỏi quyền vị trí (GPS); không được phép / xa hơn 3 km thì dùng tòa đã chọn lần trước (mặc định D3). Có thể chọn tòa hoặc chạm lên bản đồ |
| **Tiết sau học ở đâu** | chọn tòa, hoặc gõ phòng (vd `D9-301`, `D9 301`, `D9301` đều tự nhận ra tòa D9). Lưu vào `localStorage`. Để "Quay lại chỗ cũ" nếu không có tiết sau |
| Đang ở KTX? | thêm lựa chọn "về phòng KTX nghỉ" |
| Lọc nhanh / sắp xếp | Miễn phí · Có ổ điện · Trong nhà · Yên tĩnh; **Phù hợp nhất · Gần lớp tiếp theo · Gần tôi · Nghỉ được lâu nhất · Đánh giá cao · Vắng nhất** |

**Quy tắc lọc & tính đường đi bộ thực tế** (`js/router.js` › `distancesFrom()` & `js/app.js` › `measure()`):

- **Trong khuôn viên Bách Khoa**: ngay khi mở trang hoặc đổi vị trí / lớp tiếp theo, hệ thống chạy Dijkstra 1 lần trên mạng đường đi bộ nội bộ `js/paths.js` (~3.937 đỉnh) để tính **đúng quãng đường đi bộ thật (m)** và **thời gian đi bộ thật (phút)** (tốc độ 75 m/phút, bậc thang tính hệ số 1,3×; dưới 35 m tính là 0 phút). Do đó khoảng cách và số phút trên thẻ kết quả, hộp chi tiết, marker bản đồ và khi bấm **Chỉ đường** **khớp nhau 100%**.
- **Điểm ngoài khuôn viên**: ước tính ban đầu bằng đường chim bay × 1,35, và tự động cập nhật khớp tuyến đi bộ thật (Google Directions `mode=walking` / OSRM foot) khi bấm Chỉ đường.
- Giữ nơi thỏa `w = go + back ≤ T/2` (nghỉ ≥ ½ thời gian rảnh), trong bán kính 2 km, và đủ thời gian nghỉ tối thiểu của loại địa điểm (`minRest`).
- Thẻ kết quả hiển thị rõ `đi X' → nghỉ Y' → về lớp Z'` và nút chỉ đường 1 chạm; marker trên bản đồ hiển thị tổng phút đi bộ.
- **Nơi đang đóng cửa** (kể cả giờ nghỉ trưa như `07:30 – 11:30, 13:30 – 21:00`): tự đẩy **Plan B** đang mở lên trước trong danh sách; gõ tên vào ô tìm thì vẫn ra.
- **Rảnh dưới 10 phút**: chỉ gợi ý nghỉ tại chỗ / mua nước gần nhất; nếu tiết sau ở tòa khác thì gợi ý "tới lớp sớm, nghỉ ở đó".

## Đối chiếu thời gian đi bộ 10 tuyến phổ biến (Task A5)

So sánh giữa công thức đường chim bay ban đầu (`detour = 1,0`, `75 m/phút`), công thức đã hiệu chỉnh (`detour = 1,35`, `75 m/phút`) và quãng đường đi bộ thực tế trên đồ thị nội bộ `js/paths.js` / `js/paths.geojson`:

| Tuyến | Chim bay | Đường thực tế | Tỉ lệ vòng | Trước (`1,0`) | Sau (`1,35`) | Thực tế (`75 m/p`) |
|---|---:|---:|---:|---:|---:|---:|
| D9 → Thư viện TQB | 69 m | 71 m | 1,02× | 1' | 2' | 1' |
| C1 → Căng tin B5-9 | 423 m | 547 m | 1,29× | 6' | 8' | 8' |
| B1 → Digital Hub | 346 m | 487 m | 1,41× | 5' | 7' | 7' |
| D3 → Hồ Tiền | 187 m | 286 m | 1,53× | 3' | 4' | 4' |
| D3 → Highlands TĐN | 91 m | 118 m | 1,30× | 2' | 2' | 2' |
| D6 → Ghế đá D6–D8 | 22 m | 33 m | 1,52× | 1' | 1' | 1' |
| C2 → Quảng trường C1 | 86 m | 108 m | 1,26× | 2' | 2' | 2' |
| TC → Nhà ăn A1-5 | 218 m | 378 m | 1,73× | 3' | 4' | 6' |
| D8 → Sivimart TĐN | 198 m | 218 m | 1,10× | 3' | 4' | 3' |
| C9 → Mixue TĐN | 375 m | 489 m | 1,30× | 5' | 7' | 7' |
| **Trung bình 10 tuyến** | — | — | **1,35×** | Sai lệch lớn | **Khớp 7/10 tuyến** | Sai lệch ≤ 1–2' |

## Giảm số thao tác (Task A12)

| Thiết bị | Trước (Phase 1) | Sau (Phase 2) |
|---|---|---|
| Máy tính | 3–4 lần bấm (chọn thời gian → chọn vị trí → mở thẻ → bấm Chỉ đường) | **1–2 chạm** (mở trang có sẵn kết quả → bấm nút chỉ đường 1 chạm trên thẻ, hoặc mở chi tiết → Chỉ đường) |
| Điện thoại | 4+ chạm (kéo bottom sheet từ nấc peek → chọn lại thông số → mở thẻ → bấm Chỉ đường) | **1–2 chạm** (bottom sheet mở sẵn ở nấc `half` hiện ngay kết quả mặc định → bấm chỉ đường ngay hoặc mở thẻ → Chỉ đường) |

## Các chức năng chính

1. **Chỉ đường trong trường** (`js/router.js`, `js/paths.js`, `js/paths.geojson`) — đồ thị đường đi bộ từ OpenStreetMap + bổ sung các lối đi nội bộ khu C, D, Hồ Tiền, Nhà TC và gắn thuộc tính `covered: true` cho các hành lang có mái che. Chạy Dijkstra ngay trên máy, hiện tổng phút đi bộ và các bước chính (có nhãn `có mái che`). Ngoài trường dùng OSRM (`routing.openstreetmap.de`); nếu mất mạng và 1 điểm trong trường thì tự nối đường nội bộ ra biên + đường thẳng.
2. **Thông tin đã kiểm tra & Plan B** (`js/spots.js`, `js/survey.js`) — 23 địa điểm trọng điểm đã có dữ liệu khảo sát thực tế (giờ mở cửa kể cả giờ nghỉ trưa, điều kiện vào, ổ điện, chỗ ngồi, độ ồn, chi phí, mức đông sáng/trưa/chiều, Plan B). Hộp chi tiết hiện hàng chip nhanh + vùng `#crowd-now` và `#reviews`. Bấm vào Plan B sẽ mở chi tiết và tự chỉ đường tới Plan B ngay.
3. **Đánh giá & mức đông** (`js/reviews.js`, `js/seed-reviews.js`) — chấm sao 1–5, thẻ nhanh, nhận xét ≤ 300 ký tự, chụp/chọn ảnh tự nén `< 300 KB` (≤ 1280 px, JPEG ≤ 0,7). Báo "Vắng / Vừa / Đông" 1 chạm; tự hỏi khi GPS tới gần điểm chỉ đường `< 50 m`. Hiện badge mức đông 60 phút gần nhất hoặc fallback `"theo khảo sát"`. Có sẵn đánh giá khởi tạo của `"Nhóm khảo sát"` cho 15 điểm phổ biến. Báo cáo ≥ 3 lượt tự ẩn; mỗi máy 1 báo cáo/review.

## Cách gọi module `js/reviews.js` (Task B2)

`window.Reviews` cung cấp các hàm Promise chuẩn (dùng chung cho cả chế độ Firebase và chạy thử local):

```js
// 1. Lấy danh sách đánh giá (tối đa 5 bài mới nhất)
try {
  const reviews = await window.Reviews.getReviews('lib-tqb', 5);
  console.log(reviews);
} catch (err) {
  console.error(err.message);
}

// 2. Đăng đánh giá mới (có thể truyền file ảnh ở tham số thứ 2)
try {
  await window.Reviews.addReview(
    { placeId: 'lib-tqb', rating: 5, tags: ['Yên tĩnh', 'Có ổ điện'], comment: 'Tầng 4 mát, nhiều ổ cắm', crowd: 2 },
    imageFile, // hoặc null
    (progress) => console.log(Math.round(progress * 100) + '%')
  );
} catch (err) {
  alert(err.message); // thông báo tiếng Việt khi vượt giới hạn / mất mạng
}

// 3. Báo mức đông 1 chạm (1: Vắng, 2: Vừa, 3: Đông) & đọc mức đông 60 phút gần nhất
try {
  await window.Reviews.reportCrowd('lib-tqb', 2);
  const now = await window.Reviews.getCrowdNow('lib-tqb'); // { level, n, minsAgo } | null
} catch (err) {
  alert(err.message);
}

// 4. Báo cáo review không phù hợp (mỗi uid 1 lần; >= 3 lượt tự ẩn)
try {
  await window.Reviews.reportReview(reviewId);
} catch (err) {
  alert(err.message);
}

// 5. Vòng đời lắng nghe real-time (chỉ bật onSnapshot khi mở hộp chi tiết để tiết kiệm quota)
window.Reviews.watchPlace('lib-tqb');
// Khi đóng hộp chi tiết:
window.Reviews.unwatchPlace();
```

## Quy ước `placeId` & dữ liệu khảo sát (Task A6–A8)

Toàn bộ `placeId` thống nhất theo cột `placeId` trong `docs/khao-sat-dia-diem.csv` (trùng khớp 100% với `id` trong `js/data.js`), ví dụ: `D3`, `D3-5`, `D9`, `C1`, `C2`, `B1`, `TC`, `lib-tqb`, `digital-hub`, `ho-tien`, `qt-c1`, `highlands-tdn`, `tch-tqb`, `cang-tin-b59`, `nha-an-a15`.

Cập nhật dữ liệu khảo sát:

```bash
python tools/import_survey.py
```

Cập nhật mạng đường nội bộ + mái che + `js/paths.geojson`:

```bash
python tools/build_paths.py      # tải mới từ Overpass API (cần Internet)
python tools/enrich_paths.py     # bổ sung lối đi nội bộ, gắn covered=true, xuất js/paths.geojson
```

## Deploy HTTPS miễn phí (Render / Railway — chạy đủ `server.js` + SQLite + Google Places API)

Repo đã có sẵn `Dockerfile` (Node 22), `render.yaml` và `railway.json`:

### Cách 1: Render.com (khuyên dùng — 1 chạm từ GitHub)
1. Mở link deploy nhanh: `https://render.com/deploy?repo=https://github.com/canxinh226264/nghi-dau-bach-khoa` (đăng nhập bằng GitHub).
2. Render tự đọc `render.yaml` (gói **Free**, vùng **Singapore**, dùng `Dockerfile` Node 22, healthcheck `/api/health`).
3. Nếu đã có Google Places API Key thì điền vào ô **`GOOGLE_MAPS_API_KEY`** (không có có thể để trống rồi thêm sau trong mục *Environment*).
4. Bấm **Apply** → chờ ~1–2 phút sẽ có link HTTPS dạng `https://nghi-dau-bach-khoa.onrender.com` (GPS & chế độ ngoại tuyến hoạt động bình thường trên điện thoại).
   - *(Lưu ý gói Free của Render sẽ reset thư mục cục bộ khi container khởi động lại; nếu muốn giữ dữ liệu SQLite vĩnh viễn khi nâng cấp có Persistent Disk, gắn Disk vào `/var/data` và đặt `DB_PATH=/var/data/nghidau.db` — ảnh upload cũng tự lưu vào `/var/data/uploads`.)*

### Cách 2: Railway.app (có hỗ trợ Volume lưu SQLite bền vững)
1. Vào [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo** → chọn `canxinh226264/nghi-dau-bach-khoa`.
2. Railway tự nhận `railway.json` + `Dockerfile`.
3. (Khuyên dùng để giữ DB SQLite lâu dài): vào tab **Volumes → Add Volume** mount tại `/var/data`, rồi thêm biến môi trường `DB_PATH=/var/data/nghidau.db` (và `GOOGLE_MAPS_API_KEY` nếu có).
4. Vào **Settings → Networking → Generate Domain** để lấy link HTTPS.

## Triển khai HTTPS (Firebase Hosting) & QR cho phỏng vấn (Task B1, B3, B18)

- **Chạy thử (mặc định)**: `js/firebase-config.js` để `null` → đánh giá lưu trên trình duyệt hiện tại kèm đánh giá khởi tạo của `"Nhóm khảo sát"`.
- **Chạy thật (Firebase)**:
  1. Tạo project trên Firebase Console, thêm Web app.
  2. Bật **Authentication → Anonymous**; tạo **Firestore Database** và **Storage**.
  3. Dán cấu hình Web app vào `js/firebase-config.js` (`window.FIREBASE_CONFIG = {...}`).
  4. Triển khai Security Rules (`request.time` kiểm tra giới hạn 1 review/địa điểm/ngày và 1 báo đông/địa điểm/15 phút) và Hosting HTTPS (bắt buộc để GPS chạy trên điện thoại):
     ```bash
     npm i -g firebase-tools
     firebase login
     firebase use --add
     firebase deploy --only firestore,storage,hosting
     ```
  5. Tạo mã QR từ URL `https://<project-id>.web.app` và kiểm tra trên 2 máy Android + 1 iPhone trước buổi phỏng vấn.

## Hiệu năng & Ngoại tuyến (Task A11, A13, A14)

- Toàn bộ script dùng `defer`, `js/paths.js` tải lười khi bấm "Chỉ đường" lần đầu.
- Chỉ vẽ marker nằm trong vùng bản đồ đang nhìn (`map.getBounds()`), kéo thanh thời gian debounce **150 ms** và bỏ qua vẽ lại danh sách nếu kết quả không đổi.
- **Swarm** (`js/swarm.js`): luôn tắt khi vào app, cả điện thoại lẫn máy tính (kể cả lần trước đã bật); con trỏ rảnh tự ẩn khi bay đè bảng kết quả / chi tiết; giữ nút ✦ để bật trong lần dùng đó.
- **Bottom sheet**: kéo / đổi nấc chỉ dùng `translate`; chiều cao và `--sheet-h` đặt đúng 1 lần mỗi khi đổi nấc.
- **Service Worker** (`sw.js`): cache giao diện, dữ liệu khảo sát, đường nội bộ và ô bản đồ đã xem; mất mạng hiện thông báo `"Đang ngoại tuyến"`, ảnh/đánh giá từ máy chủ chỉ tải khi có mạng.

## Cấu trúc

```
index.html             khung trang
css/style.css          giao diện (sáng/tối, desktop/điện thoại)
js/data.js             địa điểm, nhu cầu, loại địa điểm, KTX
js/survey.js           dữ liệu khảo sát thực tế (tạo bằng tools/import_survey.py)
js/seed-reviews.js     đánh giá khởi tạo của "Nhóm khảo sát" cho 15 điểm phổ biến
js/spots.js            thông tin chi tiết, giờ mở cửa nhiều khung giờ, lọc nhanh, Plan B
js/paths.js            mạng đường đi bộ + thuộc tính mái che (covered)
js/paths.geojson       bản GeoJSON chuẩn của mạng đường đi bộ (có thuộc tính covered)
js/router.js           tìm đường Dijkstra, tuyến kết hợp ngoại tuyến, hướng dẫn từng bước
js/firebase-config.js  cấu hình Firebase (null = chạy thử)
js/reviews.js          đánh giá, nén ảnh < 300 KB, mức đông, báo cáo, onSnapshot theo địa điểm
js/i18n.js             tiếng Việt / tiếng Nhật: từ điển và hàm dịch (nút 日本語 trong cụm nút bản đồ)
js/icons.js            bộ icon SVG
js/swarm.js            hiệu ứng Swarm
js/app.js              logic chính: tính kết quả, bản đồ, chi tiết, chỉ đường, đánh giá, bottom sheet
sw.js                  service worker (ngoại tuyến)
firebase.json, *.rules cấu hình Firebase Hosting / Firestore / Storage
docs/                  bảng khảo sát địa điểm (CSV)
tools/                 script dựng dữ liệu (build_paths.py, enrich_paths.py, import_survey.py)
```
