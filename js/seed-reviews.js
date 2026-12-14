/* Đánh giá ban đầu do Nhóm khảo sát nhập (Task B15) dựa trên khảo sát thực tế của Team A.
 * Hiển thị tên "Nhóm khảo sát" để phân biệt rõ với đánh giá ẩn danh của người dùng.
 * Các bản ghi này giúp 15 điểm phổ biến có sẵn dữ liệu hữu ích ngay khi mở trang / phỏng vấn lần 2.
 */
window.HUST_SEED_REVIEWS = (function () {
  'use strict';

  const day = '20261208';
  const base = Date.parse('2026-12-08T09:00:00+07:00');
  const h = (hrs) => base + hrs * 3600000;

  const list = [
    // 1. Thư viện Tạ Quang Bửu
    { id: 'seed-lib-tqb-1', placeId: 'lib-tqb', rating: 5, tags: ['Yên tĩnh', 'Có ổ điện', 'Có chỗ ngồi', 'Mát'], crowd: 2,
      comment: 'Tầng 3 và tầng 4 rất yên tĩnh, điều hòa mát, nhiều bàn có ổ điện sát tường. Nhớ mang thẻ sinh viên để quẹt cổng.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(1) },
    { id: 'seed-lib-tqb-2', placeId: 'lib-tqb', rating: 4, tags: ['Yên tĩnh', 'Sạch sẽ'], crowd: 3,
      comment: 'Lưu ý thư viện đóng cửa nghỉ trưa 11:30–13:30 (khác giờ ghi trên Google Maps). Mùa thi nên đi sớm để chọn chỗ có ổ cắm.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(26) },

    // 2. HUST Digital Hub
    { id: 'seed-digital-hub-1', placeId: 'digital-hub', rating: 5, tags: ['Có ổ điện', 'Wifi tốt', 'Mát', 'Sạch sẽ'], crowd: 2,
      comment: 'Bàn rộng, gần như chỗ nào cũng có ổ điện, mở laptop ôn bài hoặc làm việc nhóm nhỏ rất ổn. Miễn phí vào cửa.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(2) },
    { id: 'seed-digital-hub-2', placeId: 'digital-hub', rating: 4, tags: ['Có ổ điện', 'Đông'], crowd: 3,
      comment: 'Giờ nghỉ trưa đóng từ 11:30–13:30. Buổi chiều tầm 14h–16h khá đông nhóm học chung nhưng vẫn xoay được ghế.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(28) },

    // 3. Tòa D3
    { id: 'seed-D3-1', placeId: 'D3', rating: 4, tags: ['Rẻ', 'Có chỗ ngồi'], crowd: 2,
      comment: 'Sảnh tầng 1 thoáng, có ngay máy bán nước tự động. Nếu có 20–30 phút giữa ca, lên tầng 3–4 hay có phòng trống mát.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(3) },
    { id: 'seed-D3-2', placeId: 'D3', rating: 4, tags: ['Yên tĩnh'], crowd: 1,
      comment: 'Vị trí trung tâm khu D nên đi sang Thư viện TQB hay D5 đều mất 1–2 phút, tiện nghỉ ngắn không lo trễ tiết.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(30) },

    // 4. Khối nối D3-5
    { id: 'seed-D3-5-1', placeId: 'D3-5', rating: 4, tags: ['Có chỗ ngồi', 'Mát'], crowd: 2,
      comment: 'Có mái che nối liền D3 và D5 nên mưa nắng đều ngồi được. Gió lùa khá mát, hợp ngồi nói chuyện cùng bạn giữa giờ.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(4) },
    { id: 'seed-D3-5-2', placeId: 'D3-5', rating: 3, tags: ['Đông'], crowd: 3,
      comment: 'Khoảng 11:30–12:30 sinh viên ra vào rất đông, hơi ồn nếu muốn ngủ trưa nhưng ngồi chờ vào lớp thì tiện.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(25) },

    // 5. Tòa D9
    { id: 'seed-D9-1', placeId: 'D9', rating: 4, tags: ['Sạch sẽ', 'Có chỗ ngồi', 'Có ổ điện'], crowd: 2,
      comment: 'Tòa mới nên hành lang sạch và rộng, có ghế chờ và vòi nước uống miễn phí đoạn giữa D7–D9.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(5) },
    { id: 'seed-D9-2', placeId: 'D9', rating: 4, tags: ['Yên tĩnh'], crowd: 1,
      comment: 'Đi bộ sang Thư viện TQB chỉ khoảng 1 phút. Nếu tiết sau ở D9 thì ngồi nghỉ ngay đây rất đỡ mất sức.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(31) },

    // 6. Tòa C1
    { id: 'seed-C1-1', placeId: 'C1', rating: 4, tags: ['Yên tĩnh', 'Mát'], crowd: 1,
      comment: 'Hành lang khu C1 dày tường nên khá mát kể cả buổi trưa, ít ồn ào. Có mái che nối sang các tòa khu C.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(6) },
    { id: 'seed-C1-2', placeId: 'C1', rating: 4, tags: ['Có chỗ ngồi'], crowd: 2,
      comment: 'Ngồi nghỉ ở hành lang tầng 2 rất yên, muốn hóng gió thì bước ra Quảng trường C1 ngay trước mặt.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(27) },

    // 7. Tòa C2
    { id: 'seed-C2-1', placeId: 'C2', rating: 4, tags: ['Yên tĩnh', 'Sạch sẽ'], crowd: 1,
      comment: 'Khu vực ít sinh viên qua lại hơn khu D, dễ tìm góc yên tĩnh để ôn bài nhanh trước giờ vào lớp.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(7) },
    { id: 'seed-C2-2', placeId: 'C2', rating: 3, tags: ['Yên tĩnh'], crowd: 2,
      comment: 'Ổ điện ở hành lang hơi ít nên nên sạc sẵn pin nếu định mở laptop, nhưng ngồi nghỉ 15–20 phút thì rất ổn.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(29) },

    // 8. Nhà B1
    { id: 'seed-B1-1', placeId: 'B1', rating: 4, tags: ['Có ổ điện', 'Wifi tốt'], crowd: 3,
      comment: 'Sảnh tầng 1 và hành lang tầng 2 có nhiều ổ điện, dân CNTT hay ngồi code giữa ca.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(8) },
    { id: 'seed-B1-2', placeId: 'B1', rating: 3, tags: ['Đông', 'Có ổ điện'], crowd: 3,
      comment: 'Buổi trưa 11:30–13:00 cực kỳ dễ kín chỗ; nếu hết bàn có thể đi bộ 3 phút sang The Coffee House Tạ Quang Bửu hoặc Nhà ăn A1-5.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(32) },

    // 9. Nhà TC
    { id: 'seed-TC-1', placeId: 'TC', rating: 4, tags: ['Mát', 'Có chỗ ngồi'], crowd: 2,
      comment: 'Sảnh tầng 1 khá thoáng, tiện cho sinh viên học các lớp ở TC hoặc gần Nhà thi đấu nghỉ chân.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(9) },
    { id: 'seed-TC-2', placeId: 'TC', rating: 3, tags: ['Đông'], crowd: 3,
      comment: 'Đầu giờ chiều và trưa khá đông sinh viên ngồi chờ lớp, nên cân nhắc đi sang TCH Tạ Quang Bửu nếu rảnh trên 30 phút.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(33) },

    // 10. Hồ Tiền
    { id: 'seed-ho-tien-1', placeId: 'ho-tien', rating: 5, tags: ['Yên tĩnh', 'Mát', 'Có chỗ ngồi'], crowd: 1,
      comment: 'Nhiều cây xanh và ghế đá quanh hồ, gió mát rượi. Đi dạo một vòng hoặc ngồi hóng gió 15 phút rất tỉnh táo.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(10) },
    { id: 'seed-ho-tien-2', placeId: 'ho-tien', rating: 4, tags: ['Yên tĩnh', 'Mát'], crowd: 2,
      comment: 'Không có ổ điện và ngoài trời nên tránh lúc mưa hoặc nắng gắt; buổi sáng và chiều muộn là đẹp nhất.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(34) },

    // 11. Quảng trường C1
    { id: 'seed-qt-c1-1', placeId: 'qt-c1', rating: 4, tags: ['Có chỗ ngồi', 'Mát'], crowd: 2,
      comment: 'Rất nhiều hàng ghế đá dưới tán cây, hiếm khi hết chỗ. Hợp ngồi trò chuyện nhóm bạn giữa giờ.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(11) },
    { id: 'seed-qt-c1-2', placeId: 'qt-c1', rating: 4, tags: ['Có chỗ ngồi'], crowd: 1,
      comment: 'Buổi sáng khá vắng và mát, trời đột ngột mưa thì chạy vào sảnh C1 ngay sát bên.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(35) },

    // 12. Highlands Coffee Trần Đại Nghĩa
    { id: 'seed-highlands-tdn-1', placeId: 'highlands-tdn', rating: 4, tags: ['Mát', 'Wifi tốt', 'Có chỗ ngồi'], crowd: 3,
      comment: 'Ngay đối diện cổng Trần Đại Nghĩa, đi từ D3 chỉ mất 2 phút. Điều hòa mát sâu, hợp nghỉ trưa dài 45–60 phút.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(12) },
    { id: 'seed-highlands-tdn-2', placeId: 'highlands-tdn', rating: 4, tags: ['Đông', 'Có ổ điện'], crowd: 3,
      comment: 'Giá đồ uống 35k–65k, giờ trưa hơi ồn và đông; nếu muốn yên và rẻ hơn có thể rẽ sang Cafe Mộc gần đó.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(36) },

    // 13. The Coffee House Tạ Quang Bửu
    { id: 'seed-tch-tqb-1', placeId: 'tch-tqb', rating: 5, tags: ['Có ổ điện', 'Wifi tốt', 'Mát', 'Có chỗ ngồi'], crowd: 2,
      comment: 'Không gian rộng rãi, bàn dài nhiều ổ cắm, wifi ổn định. Rất hợp để chạy deadline khi nhà B1 hết chỗ.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(13) },
    { id: 'seed-tch-tqb-2', placeId: 'tch-tqb', rating: 4, tags: ['Sạch sẽ', 'Mát'], crowd: 2,
      comment: 'Mở 07:00–22:00, đồ uống từ 35k–60k, ít chen chúc hơn Highlands vào khung 12h trưa.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(37) },

    // 14. Căng tin B5-9
    { id: 'seed-cang-tin-b59-1', placeId: 'cang-tin-b59', rating: 4, tags: ['Rẻ', 'Có chỗ ngồi'], crowd: 3,
      comment: 'Đồ ăn và nước uống giá sinh viên (15k–35k), bàn ghế nhiều. Rất tiện cho các bạn học khu C hoặc ở KTX.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(14) },
    { id: 'seed-cang-tin-b59-2', placeId: 'cang-tin-b59', rating: 4, tags: ['Rẻ', 'Đông'], crowd: 2,
      comment: 'Buổi trưa 11:45–12:45 khá đông và ồn, nhưng tầm 13h trở đi vắng hẳn, ngồi nghỉ ăn trưa thoải mái.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(38) },

    // 15. Nhà ăn A1-5
    { id: 'seed-nha-an-a15-1', placeId: 'nha-an-a15', rating: 4, tags: ['Rẻ', 'Có chỗ ngồi'], crowd: 3,
      comment: 'Cơm suất 25k–40k phục vụ nhanh, gần ngay nhà B1 và TC. Có quạt mát, bàn rộng.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(15) },
    { id: 'seed-nha-an-a15-2', placeId: 'nha-an-a15', rating: 4, tags: ['Rẻ'], crowd: 1,
      comment: 'Chú ý nhà ăn nghỉ giữa chiều từ 14:00–16:30. Buổi sáng ăn nhẹ rất vắng và nhanh.',
      author: 'Nhóm khảo sát', uid: 'seed-team', day, t: h(39) },
  ];

  return list.map((r) => Object.assign({ photo: null, flags: [] }, r));
})();
