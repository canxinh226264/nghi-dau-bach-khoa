# Nghỉ đâu Bách Khoa?

Trang web một màn hình giúp sinh viên ĐH Bách khoa Hà Nội tìm chỗ nghỉ trong giờ trống:
chọn số phút rảnh + nhu cầu → xem ngay nơi phù hợp, thông tin đã kiểm tra, đường đi trong trường và đánh giá của các bạn khác.

## Chạy thử

Trang là HTML/CSS/JS thuần, không cần build.

```bash
python -m http.server 5173
```

Mở `http://localhost:5173`. GPS và chế độ ngoại tuyến cần `localhost` hoặc HTTPS (mở thẳng file `index.html` vẫn chạy nhưng không có hai chức năng này).

## Đầu vào → đầu ra

| Đầu vào | Ghi chú |
|---|---|
| Thời gian rảnh (phút) | nút −/+, thanh kéo, chọn nhanh 5'–120' |
| Nhu cầu | Yên tĩnh · Giao tiếp · Đi lại · Làm việc nhỏ · Có đồ ăn · Đồ uống (chọn nhiều) |
| Vị trí hiện tại | mở trang là tự hỏi quyền vị trí (GPS); không được phép / xa hơn 3 km thì dùng tòa đã chọn lần trước (mặc định D3). Có thể chọn tòa hoặc chạm lên bản đồ |
| **Tiết sau học ở đâu** | chọn tòa, hoặc gõ phòng (vd `D9-301`, tự nhận ra tòa D9). Để "Quay lại chỗ cũ" nếu không có tiết sau |
| Đang ở KTX? | thêm lựa chọn "về phòng KTX nghỉ" |
| Lọc nhanh / sắp xếp | Miễn phí · Có ổ điện · Trong nhà · Yên tĩnh; Phù hợp nhất · Gần nhất · Đánh giá cao · Vắng nhất |

**Quy tắc lọc** (`js/app.js` › `measure()` và `compute()`):

- Đi: `go = ⌈khoảng cách × 1,35 ÷ 75 m/phút⌉`. Về: tới **lớp tiếp theo** nếu đã chọn, không thì quay lại chỗ cũ. Dưới 40 m tính là 0 (cùng tòa).
- Giữ nơi thỏa `go + back ≤ T/2` (nghỉ ≥ ½ thời gian rảnh), trong bán kính 2 km, và đủ thời gian nghỉ tối thiểu của loại địa điểm (`minRest`).
- **Nơi đang đóng cửa bị ẩn** (có dòng "Đã ẩn N nơi đang đóng cửa"); gõ tên vào ô tìm thì vẫn ra.
- **Rảnh dưới 10 phút**: chỉ gợi ý nghỉ tại chỗ / mua nước gần nhất; nếu tiết sau ở tòa khác thì gợi ý "tới lớp sớm, nghỉ ở đó".
- Hệ số 1,35 khớp với mạng đường trong trường: thử 396 cặp địa điểm, quãng đường thật trung bình gấp 1,33 lần đường chim bay.

## Các chức năng chính

1. **Chỉ đường trong trường** (`js/router.js`) — đồ thị đường đi bộ lấy từ OpenStreetMap (`js/paths.js`, ~3.900 điểm) + Dijkstra chạy ngay trên máy, có hướng dẫn từng bước ("Rẽ trái, đi 60 m … gần Thư viện TQB"). Nếu có tiết sau thì vẽ 2 chặng: tới chỗ nghỉ → tới lớp. Ngoài khu vực trường thì dùng OSRM (`routing.openstreetmap.de`); không gọi được nữa thì vẽ đường thẳng + thời gian ước tính.
2. **Thông tin đã kiểm tra** (`js/spots.js`) — giờ mở cửa, điều kiện vào, ổ điện, chỗ ngồi, độ ồn, chi phí, mức đông theo khung giờ. Nơi đã khảo sát hiện "Nhóm đã kiểm tra thực tế ngày …"; nơi chưa khảo sát hiện nhãn **ước tính** (suy từ loại địa điểm). Kèm **Plan B**: điểm dự phòng do nhóm khảo sát chọn, chưa có thì tự gợi ý nơi gần nhất cùng nhu cầu.
3. **Đánh giá & mức đông** (`js/reviews.js`) — chấm sao, chọn thẻ (Yên tĩnh, Có ổ điện…), nhận xét ≤ 300 ký tự, 1 ảnh (tự nén ≤ 1280 px). Báo "Vắng / Vừa / Đông" một chạm; trang hiện mức đông gần nhất trong 60 phút. Đang dùng GPS + chỉ đường thì tới nơi trang tự hỏi mức đông. Đánh giá bị báo cáo từ 3 lượt thì tự ẩn. Giới hạn: 1 đánh giá/nơi/ngày, 1 lần báo đông/nơi/15 phút.

## Đánh giá: chạy thử và chạy thật

- **Chạy thử (mặc định)**: `js/firebase-config.js` để `null` → đánh giá lưu trong trình duyệt đang dùng, người khác không thấy. Trang ghi rõ "Bản chạy thử".
- **Chạy thật (Firebase)**:
  1. Tạo project trên Firebase Console, thêm Web app.
  2. Bật Authentication → Anonymous; tạo Firestore Database và Storage.
  3. Dán cấu hình Web app vào `js/firebase-config.js` (`window.FIREBASE_CONFIG = {...}`).
  4. Cài Firebase CLI rồi triển khai quy tắc bảo mật và trang:
     ```bash
     npm i -g firebase-tools
     firebase login
     firebase use --add            # chọn project vừa tạo
     firebase deploy --only firestore,storage,hosting
     ```
  `firestore.rules` kiểm tra dữ liệu (số sao 1–5, nhận xét ≤ 300 ký tự, mỗi người 1 đánh giá/nơi/ngày, báo đông theo khung 15 phút, chỉ thêm được lượt báo cáo của chính mình). `storage.rules` chỉ nhận ảnh < 2 MB.

## Dữ liệu khảo sát

Bảng khảo sát nằm ở `docs/khao-sat-dia-diem.csv` (mỗi địa điểm một dòng). Đi khảo sát xong thì điền dòng tương ứng (bắt buộc cột `verifiedAt`), rồi:

```bash
python tools/import_survey.py
```

Lệnh này kiểm tra giá trị từng cột và ghi ra `js/survey.js`. Ý nghĩa các cột ghi ở đầu file `tools/import_survey.py`. Có thể làm bảng trên Google Sheets rồi tải về dạng CSV, giữ nguyên tên cột.

Dựng lại mạng đường đi bộ khi OpenStreetMap có thay đổi:

```bash
python tools/build_paths.py      # tải từ Overpass API, ghi js/paths.js
```

## Hiệu năng & hiệu ứng Swarm

- Script tải `defer`, font không chặn hiển thị, `js/paths.js` chỉ tải khi bấm "Chỉ đường" lần đầu. Kéo thanh thời gian thì gộp các lần vẽ lại theo khung hình.
- **Ngoại tuyến** (`sw.js`): giao diện, dữ liệu và ô bản đồ đã xem được lưu lại; mất mạng vẫn xem danh sách, chi tiết, chỉ đường trong trường (trang hiện dòng "Đang ngoại tuyến").
- **Swarm** (`js/swarm.js`, bầy con trỏ dựng giao diện): theo phản hồi phỏng vấn (lag, che nội dung), giờ mặc định **tắt trên điện thoại**; trên máy tính chỉ chạy đoạn mở màn ở lần mở trang đầu rồi tự tắt. Thao tác thường cập nhật ngay, không chờ hiệu ứng. Rê chuột vào bảng thì con trỏ rảnh ẩn hẳn. Bấm ✦ để bật lại chế độ đầy đủ (dựng lại theo từng thao tác, node bay tới các khu vực); lựa chọn được ghi nhớ.

## Giao diện điện thoại

Bảng tìm kiếm thành bottom sheet 3 nấc (kéo hoặc chạm thanh xám), tự thu gọn khi kéo bản đồ và khi đang chỉ đường. Nút ⤡ thu cả bảng thành nút "Tìm chỗ nghỉ". Hộp viết đánh giá mở từ dưới lên.

## Dữ liệu địa điểm

`js/data.js` gồm khoảng 80 địa điểm và 13 tòa KTX. Tọa độ và mạng đường lấy từ OpenStreetMap (© OpenStreetMap contributors, ODbL), tra cứu tháng 11–12/2026. Giờ mở cửa chưa khảo sát thì lấy từ OSM (ghi nhãn "OSM") nếu có.

## Cấu trúc

```
index.html             khung trang
css/style.css          giao diện (sáng/tối, desktop/điện thoại)
js/data.js             địa điểm, nhu cầu, loại địa điểm, KTX
js/survey.js           dữ liệu khảo sát thực tế (tạo bằng tools/import_survey.py)
js/spots.js            thông tin chi tiết, giờ mở cửa, bộ lọc nhanh, Plan B
js/paths.js            mạng đường đi bộ (tạo bằng tools/build_paths.py)
js/router.js           tìm đường + hướng dẫn từng bước
js/firebase-config.js  cấu hình Firebase (null = chạy thử)
js/reviews.js          đánh giá, ảnh, mức đông, báo cáo (Firebase hoặc lưu trên máy)
js/icons.js            bộ icon SVG
js/swarm.js            hiệu ứng Swarm
js/app.js              logic chính: tính kết quả, bản đồ, chi tiết, chỉ đường, đánh giá, bottom sheet
sw.js                  service worker (ngoại tuyến)
firebase.json, *.rules cấu hình Firebase Hosting / Firestore / Storage
docs/                  bảng khảo sát địa điểm
tools/                 script dựng dữ liệu
```
