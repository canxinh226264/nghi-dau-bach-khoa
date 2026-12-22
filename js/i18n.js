/* Đa ngôn ngữ: tiếng Việt (gốc) và tiếng Nhật.
 *  - Chuỗi tiếng Việt trong mã chính là khóa: I18N.t('Đi {0}', x). Tiếng Việt thì giữ nguyên, tiếng Nhật thì tra JA rồi tới RULES.
 *  - Thêm chữ mới vào trang: viết tiếng Việt như thường, rồi thêm bản dịch vào JA bên dưới (thiếu thì hiện tiếng Việt).
 *  - Tên riêng (đường, quán) giữ chữ Việt để khớp với biển hiệu ngoài đời.
 */
window.I18N = (function () {
  'use strict';

  const JA = {
    // ── Khung trang ──
    'Nghỉ đâu Bách Khoa': 'Bách Khoa どこで休む？',
    'Nghỉ đâu Bách Khoa?': 'Bách Khoa どこで休む？',
    'Chọn thời gian trống và nhu cầu — xem ngay chỗ nghỉ gần bạn.': '空き時間と目的を選ぶだけで、近くの休憩場所がすぐ見つかります。',
    'Bản đồ khu vực Đại học Bách khoa Hà Nội': 'ハノイ工科大学周辺の地図',
    'Kéo hoặc chạm để mở rộng / thu gọn': 'ドラッグまたはタップで開閉',
    'Tiêu đề': 'タイトル',
    'Thu gọn bảng': 'パネルを閉じる',
    'Thu gọn thành nút': 'ボタンに縮小',
    'Thời gian rảnh': '空き時間',
    'Bạn rảnh bao lâu?': '空き時間はどれくらい？',
    'Bớt thời gian': '時間を減らす',
    'Thêm thời gian': '時間を増やす',
    'Số phút rảnh': '空き時間（分）',
    'phút': '分',
    'Kéo để chọn số phút rảnh': 'スライドして空き時間を選択',
    'Chọn nhanh': 'クイック選択',
    'Nhu cầu': '目的',
    'Bạn cần gì?': '何をしたい？',
    'Bỏ chọn': '選択を解除',
    'Vị trí': '現在地',
    'Bạn đang ở đâu?': '今どこにいますか？',
    'Vị trí hiện tại': '現在地',
    'Chọn vị trí trên bản đồ': '地図で場所を選ぶ',
    'Chạm bản đồ để chọn': '地図をタップして選択',
    'Tiết sau học ở đâu?': '次の授業はどこ？',
    'Tòa học tiết sau': '次の授業の棟',
    'Phòng, vd D9-301': '教室 例: D9-301',
    'Phòng học tiết sau (không bắt buộc)': '次の授業の教室（任意）',
    'Tính cả đường về lớp tiếp theo, không chỉ quay lại chỗ cũ.': '元の場所だけでなく、次の教室までの移動も計算します。',
    'Mình đang ở ký túc xá': '学生寮に住んでいます',
    'Thêm lựa chọn về phòng KTX nghỉ': '寮の部屋で休む選択肢を追加',
    'Tòa KTX của bạn': 'あなたの寮',
    'Kết quả': '結果',
    'Đang tìm…': '検索中…',
    'Lọc nhanh': 'クイックフィルター',
    'Tìm tên: D3, cà phê, hồ…': '名前で検索: D3、カフェ、湖…',
    'Lọc kết quả theo tên': '名前で結果を絞り込む',
    'Sắp xếp kết quả': '結果の並べ替え',
    'Phù hợp nhất': 'おすすめ順',
    'Gần lớp tiếp theo': '次の教室に近い',
    'Gần tôi': '現在地に近い',
    'Nghỉ được lâu nhất': '長く休める順',
    'Đánh giá cao': '評価が高い',
    'Vắng nhất': '空いている順',
    'Tìm chỗ nghỉ': '休憩場所を探す',
    'Mở bảng tìm chỗ nghỉ': '検索パネルを開く',
    'Điều khiển': '操作',
    'Phóng to': '拡大',
    'Thu nhỏ': '縮小',
    'Về khuôn viên Bách Khoa': 'キャンパスに戻る',
    'Về khuôn viên': 'キャンパスに戻る',
    'Về vị trí của bạn': '現在地に戻る',
    'Vị trí của bạn': '現在地',
    'Bật/tắt hiệu ứng Swarm': 'Swarmエフェクトのオン/オフ',
    'Hiệu ứng Swarm': 'Swarmエフェクト',
    'Xóa chỉ đường': 'ルートを消す',
    'Chạm vào bản đồ để đặt vị trí của bạn': '地図をタップして現在地を設定',
    'Hủy': 'キャンセル',
    'Báo mức đông': '混雑状況を報告',
    'Đang ngoại tuyến — vẫn xem được danh sách, chi tiết và đường đi trong trường.': 'オフラインです。一覧・詳細・構内ルートは引き続き使えます。',

    // ── Nhãn hiệu ứng ──
    'Bảng tìm kiếm': '検索パネル', 'Chi tiết': '詳細', 'Bản đồ': '地図', 'Chọn vị trí': '場所を選択', 'Khuôn viên': 'キャンパス',
    'Xóa tuyến': 'ルートを消去', 'Tuyến đường': 'ルート', 'Tuyến đi bộ': '徒歩ルート',

    // ── Thời gian, đơn vị ──
    'vừa xong': 'たった今', '{0} phút trước': '{0}分前', '{0} giờ trước': '{0}時間前', '{0} ngày trước': '{0}日前',
    '{0}\'': '{0}分', '{0}\' trước': '{0}分前',
    '{0} trên 5 sao': '5つ星中{0}',

    // ── Nơi gợi ý tạo lúc chạy ──
    'Phòng KTX {0} của bạn': '寮 {0} の自分の部屋', 'Phòng {0}': '{0} の部屋',
    'Về phòng ở {0} để nghỉ trưa, chợp mắt, cất đồ hoặc thay đồ. Thời gian đã tính cả đi về tòa {1} và quay lại.': '{0} の部屋に戻って昼休み、仮眠、荷物置き、着替えができます。時間は {1} までの往復を含みます。',
    'Nếu ngủ trưa, hãy đặt báo thức sớm hơn giờ phải rời phòng vài phút.': '昼寝をするなら、部屋を出る時間の数分前にアラームをセットしましょう。',
    'Tới lớp sớm, nghỉ ở {0}': '早めに移動して {0} で休む', 'Nghỉ ở {0}': '{0} で休む',
    'Thời gian quá ngắn để đi đâu thêm. Đi thẳng tới {0}, ngồi ở sảnh hoặc hành lang, uống nước và thả lỏng tới giờ vào lớp.': '寄り道する時間はありません。{0} に直行し、ロビーか廊下に座って水分をとり、授業まで一息つきましょう。',
    'Đứng dậy vươn vai, nhìn ra xa 20 giây để mắt đỡ mỏi.': '立って伸びをし、20秒ほど遠くを見ると目の疲れが和らぎます。',
    'Nghỉ ngay tại chỗ': 'その場で休む', 'Nghỉ ngay tại {0}': '{0} でそのまま休む', 'Tại chỗ': 'この場所',
    'Thời gian quá ngắn để đi đâu xa. Tìm một chỗ ngồi gần nhất, uống nước, nhắm mắt thư giãn vài phút.': '遠くへ行く時間はありません。近くに座って水分をとり、数分間目を閉じて休みましょう。',
    'Thời gian quá ngắn để đi đâu xa. Ngồi lại ở sảnh, hành lang hoặc phòng học trống của {0}, uống nước và thả lỏng vài phút.': '遠くへ行く時間はありません。{0} のロビー、廊下、空き教室に座り、水分をとって数分くつろぎましょう。',
    '{0} · phòng {1}': '{0}・{1} 教室',
    '{0} · gần {1}': '{0}・{1} 付近', 'Điểm đã chọn': '選択した地点', 'gần {0}': '{0} 付近', 'vị trí hiện tại': '現在地', 'điểm đã chọn': '選択した地点',

    // ── Quy tắc, danh sách ──
    '< {0} · mua nước / nghỉ tại chỗ': '{0}未満・飲み物 / その場で休憩',
    'đi + về ≤ {0} · nghỉ ≥ {0}': '往復 ≤ {0}・休憩 ≥ {0}',
    '{0} lượt báo trong 60 phút': '直近60分の報告 {0}件',
    'Mức đông thường gặp vào {0} (dữ liệu khảo sát)': '{0}の通常の混雑度（調査データ）',
    'theo khảo sát': '調査データ',
    'đi {0} → nghỉ {1}': '移動{0} → 休憩{1}', 'tại chỗ · nghỉ {0}': 'その場・休憩{0}',
    'đi {0} → nghỉ {1} → về lớp {2}': '行き{0} → 休憩{1} → 教室へ{2}', 'đi {0} → nghỉ {1} → về {2}': '行き{0} → 休憩{1} → 戻り{2}',
    'Miễn phí': '無料', 'Plan B thay cho {0}': '{0} の代わり（プランB）',
    'Chỉ đường tới {0}': '{0} へのルート', 'Chỉ đường ngay (1 chạm)': 'すぐにルート表示',
    'nghỉ': '休憩', 'từ {0}': '{0} から', 'từ {0} → lớp {1}': '{0} から → 教室 {1}',
    'Gợi ý cho {0} phút': '{0}分のおすすめ', 'Chỉ có {0} phút — đừng đi xa': '{0}分しかありません。近場で休みましょう',
    'Nên đi thẳng tới {0} rồi nghỉ ở đó, hoặc tạt qua mua nước nếu kịp.': '{0} に直行してそこで休むか、間に合えば飲み物を買いましょう。',
    'Nên đi thẳng tới {0} rồi nghỉ ở đó.': '{0} に直行してそこで休みましょう。',
    'Nên mua nước ở điểm gần nhất rồi quay lại, hoặc nghỉ ngay tại {0}.': '一番近い場所で飲み物を買って戻るか、{0} でそのまま休みましょう。',
    'Không có điểm mua nước nào đủ gần để đi và về kịp. Nghỉ ngay tại {0} là hợp lý nhất.': '往復できる距離に飲み物を買える場所がありません。{0} でそのまま休むのが一番です。',
    '{0} nơi phù hợp': '{0}件見つかりました', 'Chưa có nơi phù hợp': '該当する場所がありません',
    'Không có kết quả khớp “{0}”.': '「{0}」に一致する結果はありません。',
    'Với {0} phút rảnh, không có nơi nào vừa nhu cầu vừa đảm bảo nghỉ ≥ ½ thời gian.': '空き時間{0}分では、条件に合い、かつ半分以上休める場所がありません。',
    'Xóa từ khóa': 'キーワードを消す', 'Bỏ lọc nhu cầu': '目的の絞り込みを解除', 'Bỏ lọc nhanh': 'フィルターを解除', 'Thử {0} phút': '{0}分で試す',
    'Đã ẩn {0} nơi đang đóng cửa lúc này (đã ưu tiên Plan B nếu có).': '現在閉まっている{0}件を非表示にしました（プランBがあれば優先表示）。',
    '{0} · tổng {1} đi bộ': '{0}・徒歩合計{1}', '{0} · tại chỗ': '{0}・この場所',
    'Bạn ở đây · {0}': '現在地・{0}', 'Tiết sau · {0}': '次の授業・{0}',

    // ── Chi tiết ──
    'Chưa khảo sát thực tế': '現地調査はまだです', 'ước tính': '推定', 'Lấy từ OpenStreetMap': 'OpenStreetMap より',
    'Chưa có dữ liệu': 'データなし', 'Đang mở': '営業中', 'Đã đóng': '閉店中', 'Ổ điện: {0}': 'コンセント: {0}', 'Độ ồn: {0}': '騒音: {0}',
    'Đã kiểm tra ngày {0}': '{0} に確認済み', 'Chưa kiểm tra': '未確認', '— một số thông tin đang ước tính theo loại địa điểm.': '— 一部の情報は場所の種類から推定しています。',
    'Thông tin địa điểm': '場所の情報', 'Giờ mở cửa': '営業時間', 'Điều kiện': '利用条件', 'Ổ điện': 'コンセント', 'Chỗ ngồi': '座席', 'Độ ồn': '騒音', 'Chi phí': '費用',
    'Thường gặp': '通常の混雑', '{0} vào {1}': '{1}は{0}',
    'Nếu đầy / đóng cửa → Plan B': '満席・閉店のとき → プランB', '{0} · cách đây {1}': '{0}・ここから {1}',
    '(~{0} đi bộ)': '（徒歩約{0}）', '(ngay cạnh)': '（すぐ隣）',
    'Gợi ý tự động · bấm để mở & chỉ đường': '自動提案・タップでルート表示', 'Nhóm đã kiểm tra · bấm để mở & chỉ đường': '調査チーム確認済み・タップでルート表示',
    'Thường gặp vào {0} (chưa có báo cáo trong 60 phút)': '{0}の目安（直近60分の報告なし）', 'Chưa ai báo': '報告なし', 'trong 60 phút qua': '直近60分',
    'Bạn đang ở đây? Báo nhanh bằng 1 chạm:': '今ここにいますか？ワンタップで報告:',
    'Cảm ơn! Bạn đã báo “{0}” — báo lại sau {1} phút.': 'ありがとうございます！「{0}」と報告済みです。{1}分後に再報告できます。',
    'Mức đông lúc này': '現在の混雑状況',
    'Bạn': 'あなた', 'Nhóm khảo sát': '調査チーム', 'Ẩn danh': '匿名', 'Ảnh đánh giá sẽ tải khi có mạng': '写真はオンライン時に読み込まれます',
    'Xem ảnh lớn': '写真を拡大', 'Ảnh đánh giá': 'レビューの写真', 'Lúc đó: {0}': '当時: {0}', 'Báo cáo': '報告する',
    'Đang ngoại tuyến — đánh giá mới và ảnh từ máy chủ sẽ tải khi có mạng.': 'オフラインです。新しいレビューと写真はオンライン時に読み込まれます。',
    'Bản chạy thử: đánh giá mới của bạn lưu trên máy này (kèm đánh giá khởi tạo của Nhóm khảo sát).': '試用版: 新しいレビューはこの端末に保存されます（調査チームの初期レビューも表示）。',
    'Đánh giá': 'レビュー', '{0} đánh giá': '{0}件のレビュー', 'Chưa có đánh giá — hãy là người đầu tiên.': 'まだレビューがありません。最初の一人になりましょう。',
    'Viết đánh giá': 'レビューを書く', 'Hôm nay bạn đã đánh giá': '本日はレビュー済みです', 'Xem thêm {0} đánh giá': 'レビューをあと{0}件表示',
    'nghỉ tại chỗ': 'その場で休憩', 'đi': '行き', 'về lớp': '教室へ', 'về': '戻り',
    'Rời {0}': '{0} を出発', 'Tới {0}': '{0} に到着', 'Rời đi để kịp vào lớp': '授業に間に合うように出発', 'Rời đi để kịp quay lại': '戻るために出発',
    'Vào lớp {0} (hết {1})': '{0} で授業開始（{1}経過）', 'Về lại {0} (hết {1})': '{0} に戻る（{1}経過）',
    'Với {0} phút rảnh, nơi này không đảm bảo nghỉ ≥ ½ thời gian (đi + về {1}).': '空き時間{0}分では、半分以上の休憩を確保できません（往復{1}）。',
    'Với {0} phút rảnh, nơi này không đảm bảo nghỉ ≥ ½ thời gian (đi + về {1}, hoặc không hợp với thời gian ngắn).': '空き時間{0}分では、半分以上の休憩を確保できません（往復{1}、または短時間には不向き）。',
    '{0}. Xem Plan B bên dưới.': '{0}。下のプランBをご覧ください。', 'Danh sách': '一覧',
    '{0} · cách {1} (≈ {2} đi bộ)': '{0}・{1}（徒歩約{2}）', 'Thời gian {0} phút của bạn': 'あなたの{0}分の使い方', 'Giới thiệu': '紹介',
    'Chỉ đường': 'ルート', 'Xem trên bản đồ': '地図で見る',

    // ── Chỉ đường ──
    'Đường đi bộ trong khu vực trường': '大学周辺の徒歩ルート', 'Tuyến đi bộ thực tế': '実際の徒歩ルート',
    'Đường nội bộ + đường thẳng (đang ngoại tuyến)': '構内ルート＋直線（オフライン）', 'Ước tính (không tải được tuyến đường)': '推定（ルートを取得できません）',
    '{0} ({1} bước)': '{0}（{1}ステップ）', 'có mái che': '屋根あり', '· gần {0}': '・{0} 付近', 'Tới nơi': '到着',
    'Đang tìm đường đi bộ…': '徒歩ルートを検索中…', 'Tổng {0} phút đi bộ': '徒歩合計 {0}分', '· chặng đi {0} ({1})': '・行き {0}（{1}）',
    'Chặng về lớp {0}: {1} · {2} phút': '教室 {0} まで: {1}・{2}分', 'Có ~{0} đoạn đi dưới mái che': '約{0}は屋根の下を歩けます',
    'Các bước đi chính': '主な道順', 'Đường tới lớp tiếp theo': '次の教室への道順',
    'Đi + về {0} — bạn vẫn nghỉ được {1} (≥ ½ thời gian).': '往復{0}で、{1}休めます（空き時間の半分以上）。',
    'Theo tuyến thực tế, đi + về mất {0} — chỉ còn nghỉ {1} (< ½ thời gian). Cân nhắc chọn nơi gần hơn.': '実際のルートでは往復{0}かかり、休憩は{1}だけです（半分未満）。もっと近い場所を検討してください。',
    '{0} đi bộ': '徒歩{0}',

    // ── Hỏi mức đông, thông báo ──
    'Bạn đã tới {0}?': '{0} に着きましたか？', 'Chỗ này giờ đông không?': '今、混んでいますか？', 'Đóng': '閉じる',
    'Cảm ơn bạn! Đã báo “{0}” cho mọi người.': 'ありがとうございます！「{0}」とみんなに共有しました。',
    'Bạn đang cách Bách Khoa {0} — ngoài phạm vi, tạm dùng {1}.': '大学から{0}離れており範囲外です。{1} を現在地として使います。',
    'Đang xác định vị trí của bạn…': '現在地を取得中…', 'Đã dùng vị trí hiện tại của bạn ({0}).': '現在地を使用しています（{0}）。',
    'Chưa được phép truy cập vị trí — đang dùng {0}. Bạn có thể chọn tòa trong danh sách hoặc chạm bản đồ.': '位置情報が許可されていないため {0} を使用中です。リストで棟を選ぶか、地図をタップしてください。',
    'Không lấy được vị trí — đang dùng {0}. Bạn có thể chọn tòa trong danh sách hoặc chạm bản đồ.': '位置情報を取得できないため {0} を使用中です。リストで棟を選ぶか、地図をタップしてください。',
    'Đã thêm lựa chọn về phòng KTX {0} (nếu đủ thời gian).': '寮 {0} に戻る選択肢を追加しました（時間が足りる場合）。',
    'Đã bật hiệu ứng Swarm.': 'Swarmエフェクトをオンにしました。', 'Đã tắt hiệu ứng Swarm.': 'Swarmエフェクトをオフにしました。',
    'Báo cáo đánh giá này là không phù hợp? Đánh giá có từ {0} lượt báo cáo sẽ tự ẩn.': 'このレビューを不適切として報告しますか？報告が{0}件以上になると自動的に非表示になります。',
    'Đã báo cáo — đánh giá này đã được ẩn với bạn.': '報告しました。このレビューはあなたには表示されません。',

    // ── Chọn vị trí ──
    'Vị trí tùy chọn': '指定した場所', 'Quay lại chỗ cũ': '元の場所に戻る',
    'Đã tính cả đường từ chỗ nghỉ tới lớp {0}.': '休憩場所から教室 {0} までの移動も計算済みです。',
    'Chọn tòa của tiết sau để tính cả đường về lớp. Hoặc gõ phòng, vd D9-301.': '次の授業の棟を選ぶと教室までの移動も計算します。教室番号（例: D9-301）の入力もできます。',
    'Chưa nhận ra tòa — chọn tòa trong danh sách bên cạnh.': '棟を特定できません。隣のリストから選んでください。',
    'Giảng đường khu D': 'D地区の講義棟', 'Giảng đường khu C': 'C地区の講義棟', 'Tòa & không gian khác': 'その他の棟・スペース',

    // ── Biểu mẫu đánh giá ──
    'Đánh giá {0}': '{0} のレビュー', 'Số sao': '星の数', '{0} sao': '星{0}つ', 'Chạm để chấm điểm': 'タップして評価',
    'Lúc này ở đây thế nào?': '今の混み具合は？', 'Điểm nổi bật': '特徴', 'Nhận xét': 'コメント', '(không bắt buộc)': '（任意）',
    'Chỗ ngồi, ổ điện, giá, có hợp để chợp mắt không…': '座席、コンセント、値段、仮眠に向いているかなど…',
    'Chụp ảnh': '写真を撮る', 'Chọn ảnh': '写真を選ぶ', 'Ảnh xem trước': 'プレビュー', 'Bỏ ảnh': '写真を削除', 'Đăng': '投稿',
    'Đăng ẩn danh. Bản chạy thử: đánh giá chỉ lưu trên máy này.': '匿名で投稿されます。試用版: レビューはこの端末にのみ保存されます。',
    'Đăng ẩn danh. Mọi người sẽ thấy đánh giá này.': '匿名で投稿され、全員に公開されます。',
    'Tệ': '悪い', 'Chưa ổn': 'いまひとつ', 'Tạm được': 'まあまあ', 'Tốt': '良い', 'Rất tốt': 'とても良い',
    'Hãy chọn một tệp ảnh.': '画像ファイルを選んでください。', 'Ảnh quá lớn (trên 25 MB).': '画像が大きすぎます（25MB超）。', 'Đang nén…': '圧縮中…',
    'Hãy chọn số sao.': '星の数を選んでください。', 'Đang đăng…': '投稿中…', 'Đã đăng': '投稿しました', 'Không đăng được, thử lại nhé.': '投稿できませんでした。もう一度お試しください。',

    // ── Lỗi từ js/reviews.js ──
    'Đang ngoại tuyến — cần kết nối mạng để thực hiện thao tác này.': 'オフラインです。この操作にはネット接続が必要です。',
    'Bạn đã đạt giới hạn gửi cho địa điểm này (hoặc quyền gửi bị từ chối). Vui lòng thử lại sau.': 'この場所への送信上限に達したか、送信が拒否されました。後でもう一度お試しください。',
    'Bạn đã gửi cho địa điểm này trong khung thời gian hiện tại rồi.': 'この時間帯はすでに送信済みです。',
    'Mạng yếu hoặc mất kết nối — không gửi được lúc này, hãy thử lại sau nhé.': '通信状況が悪く送信できません。後でもう一度お試しください。',
    'Ảnh không hợp lệ hoặc vượt quá 2 MB — hãy chọn ảnh nhỏ hơn.': '画像が無効か2MBを超えています。小さい画像を選んでください。',
    'Đã có lỗi xảy ra, vui lòng thử lại.': 'エラーが発生しました。もう一度お試しください。',
    'Không đọc được ảnh này.': 'この画像を読み込めません。', 'Không nén được ảnh.': '画像を圧縮できませんでした。',
    'Hôm nay bạn đã đánh giá nơi này rồi — mai quay lại nhé.': '本日はこの場所をレビュー済みです。また明日どうぞ。',
    'Bộ nhớ trình duyệt đã đầy — thử đăng lại mà không kèm ảnh.': 'ブラウザの保存領域がいっぱいです。写真なしでお試しください。',
    'Ảnh vẫn lớn hơn 2 MB sau khi nén — chọn ảnh khác.': '圧縮後も2MBを超えています。別の写真を選んでください。',
    'Đang ngoại tuyến — đánh giá trực tuyến sẽ tải khi có mạng.': 'オフラインです。レビューはオンライン時に読み込まれます。',
    'Không kết nối được máy chủ đánh giá — tạm lưu trên máy này.': 'レビューサーバーに接続できないため、この端末に保存します。',
    'Đang ngoại tuyến — hãy kết nối mạng để gửi đánh giá.': 'オフラインです。レビューの送信にはネット接続が必要です。',
    'Đang ngoại tuyến — cần có mạng để gửi báo cáo mức đông.': 'オフラインです。混雑状況の報告にはネット接続が必要です。',
    'Hãy chọn số sao (1–5).': '星の数（1〜5）を選んでください。', 'Mức đông không hợp lệ.': '混雑度が無効です。',
    'Không đăng được đánh giá, vui lòng thử lại.': 'レビューを投稿できませんでした。もう一度お試しください。',
    'Không gửi được báo cáo mức đông.': '混雑状況を送信できませんでした。', 'Không gửi được báo cáo đánh giá.': 'レビューの報告を送信できませんでした。', 'Không tải được danh sách đánh giá.': 'レビューを読み込めませんでした。', 'Không tải được tình trạng đông.': '混雑状況を読み込めませんでした。', 'Không gửi được báo cáo.': '報告を送信できませんでした。',

    // ── Đăng nhập, đánh giá Google, máy chủ (js/auth.js, js/reviews.js, server.js) ──
    'Đăng nhập': 'ログイン', 'Đăng ký': '新規登録', 'Đăng xuất': 'ログアウト', 'Tạo tài khoản': 'アカウント作成',
    'Đăng nhập tài khoản': 'アカウントにログイン', 'Đăng nhập / Tài khoản': 'ログイン / アカウント',
    'Đăng nhập / Đăng ký để gửi đánh giá': 'ログイン / 新規登録してレビューを投稿', 'Tài khoản: {0} ({1})': 'アカウント: {0}（{1}）', 'Tài khoản của bạn': 'あなたのアカウント',
    'Đã lưu trong SQLite riêng': '専用データベースに保存済み', 'Tài khoản chạy thử trên máy': 'この端末の試用アカウント',
    'Đăng nhập để gửi đánh giá và lưu vào cơ sở dữ liệu riêng.': 'レビューを投稿するにはログインしてください。',
    'Tên hiển thị': '表示名', 'Vd: Nguyễn Văn A': '例: 山田太郎', 'Mật khẩu': 'パスワード', 'Tối thiểu 6 ký tự': '6文字以上',
    'Tài khoản & đánh giá được lưu bảo mật trong cơ sở dữ liệu SQLite riêng.': 'アカウントとレビューは専用のデータベースに保存されます。',
    'Đang mở web tĩnh: tài khoản tạm lưu trên trình duyệt (chạy `node server.js` để dùng SQLite riêng).': '静的モード: アカウントはブラウザに一時保存されます（データベースを使うには `node server.js` を実行）。',
    'Đang đăng nhập…': 'ログイン中…', 'Đang tạo…': '作成中…', 'Xin chào, {0}!': 'ようこそ、{0}さん！', 'Đã đăng xuất.': 'ログアウトしました。', 'Không thực hiện được.': '処理できませんでした。',
    'Tên hiển thị cần từ 2 đến 40 ký tự.': '表示名は2〜40文字で入力してください。', 'Email không hợp lệ.': 'メールアドレスが無効です。', 'Mật khẩu cần tối thiểu 6 ký tự.': 'パスワードは6文字以上で入力してください。',
    'Email này đã được đăng ký — hãy chuyển sang Đăng nhập.': 'このメールアドレスは登録済みです。ログインしてください。',
    'Hãy nhập đầy đủ email và mật khẩu.': 'メールアドレスとパスワードを入力してください。', 'Email hoặc mật khẩu không đúng.': 'メールアドレスまたはパスワードが正しくありません。',
    'Người dùng': 'ユーザー', 'Xóa': '削除', 'Đăng nhập để đánh giá': 'ログインしてレビュー', 'Bản chạy thử: đánh giá lưu trên máy này.': '試用版: レビューはこの端末に保存されます。',
    'Đánh giá được lưu vào cơ sở dữ liệu riêng · đang đăng nhập: {0}.': 'レビューは専用データベースに保存されます・ログイン中: {0}', 'Đánh giá được lưu vào cơ sở dữ liệu riêng · đăng nhập để gửi đánh giá.': 'レビューは専用データベースに保存されます・投稿にはログインが必要です',
    '{0} · đi bộ {1} ({2})': '{0}・徒歩 {1}（{2}）', 'Đường đi bộ nội bộ trong trường': '構内の徒歩ルート', 'Tuyến đi bộ Google Maps': 'Googleマップの徒歩ルート', 'Tuyến đi bộ thực tế (OSM)': '実際の徒歩ルート（OSM）',
    'Đăng với tên {0}.': '{0} の名前で投稿されます。', 'Đăng ẩn danh.': '匿名で投稿されます。', 'Lưu trực tiếp vào cơ sở dữ liệu SQLite riêng.': '専用データベースに保存されます。',
    'Bản chạy thử: đánh giá chỉ lưu trên máy này.': '試用版: レビューはこの端末にのみ保存されます。', 'Mọi người sẽ thấy đánh giá này.': 'このレビューは全員に公開されます。',
    'Xóa đánh giá này của bạn khỏi cơ sở dữ liệu?': 'このレビューをデータベースから削除しますか？', 'Đã xóa đánh giá của bạn.': 'レビューを削除しました。', 'Không xóa được đánh giá.': 'レビューを削除できませんでした。',
    'Hãy đăng nhập để viết đánh giá và lưu vào cơ sở dữ liệu.': 'レビューを書くにはログインしてください。', 'Hãy đăng nhập để viết đánh giá và lưu vào hệ thống.': 'レビューを書くにはログインしてください。',
    'Không tải được dữ liệu từ máy chủ.': 'サーバーからデータを読み込めませんでした。', 'Không hỗ trợ xóa ở chế độ Firebase.': 'Firebaseモードでは削除できません。',
    'Bạn đã đạt giới hạn gửi cho địa điểm này (hoặc không có quyền). Vui lòng thử lại sau.': 'この場所への送信上限に達したか、権限がありません。後でもう一度お試しください。',
    'Vui lòng đăng nhập để đăng đánh giá.': 'レビューを投稿するにはログインしてください。', 'Vui lòng đăng nhập.': 'ログインしてください。', 'Địa điểm không hợp lệ.': '場所が無効です。',
    'Hãy chọn số sao từ 1 đến 5.': '星の数を1〜5から選んでください。', 'Không tìm thấy đánh giá.': 'レビューが見つかりません。', 'Không thể tự báo cáo đánh giá của chính bạn.': '自分のレビューは報告できません。',
    'Bạn chỉ có thể xóa đánh giá của chính mình.': '削除できるのは自分のレビューだけです。', 'Mức đông phải là 1 (Vắng), 2 (Vừa) hoặc 3 (Đông).': '混雑度は1（空いている）、2（やや混雑）、3（混雑）のいずれかです。',
    'Bạn đã báo mức đông cho nơi này trong 15 phút gần đây.': 'この場所は直近15分以内に報告済みです。', 'Dữ liệu gửi lên quá lớn.': '送信データが大きすぎます。', 'Định dạng ảnh không hợp lệ (chỉ nhận JPEG/PNG/WebP).': '画像形式が無効です（JPEG/PNG/WebPのみ）。', 'Ảnh vượt quá giới hạn 2 MB.': '画像が2MBの上限を超えています。', 'Lỗi máy chủ nội bộ.': 'サーバー内部エラーです。',

    // ── Nhu cầu, loại địa điểm (js/data.js) ──
    'Yên tĩnh': '静か', 'Ngồi yên, chợp mắt': '静かに座る・仮眠', 'Giao tiếp': 'おしゃべり', 'Ngồi cùng bạn bè': '友達と過ごす',
    'Đi lại': '体を動かす', 'Đi dạo, vận động nhẹ': '散歩・軽い運動', 'Làm việc nhỏ': 'ちょっと作業', 'Mở laptop, ôn bài': 'PC作業・復習',
    'Có đồ ăn': '食べる', 'Ăn nhẹ, ăn trưa': '軽食・ランチ', 'Đồ uống': '飲み物', 'Cà phê, trà, nước': 'コーヒー・お茶・水',
    'Giảng đường / tòa học': '講義棟', 'Thư viện': '図書館', 'Không gian sáng tạo': 'クリエイティブスペース', 'Khoảng sân / ghế đá': '広場・ベンチ',
    'Công viên / hồ': '公園・湖', 'Thể thao': 'スポーツ', 'Quán cà phê': 'カフェ', 'Trà sữa / kem': 'タピオカ・アイス', 'Nhà ăn / căng tin': '学食・食堂',
    'Quán ăn': '飲食店', 'Cửa hàng tiện lợi': 'コンビニ', 'Máy bán nước': '自動販売機', 'Trung tâm thương mại': 'ショッピングモール', 'Ký túc xá': '学生寮', 'Ngay tại chỗ': 'この場所',

    // ── Nhãn thông tin (js/spots.js) ──
    'Cần thẻ': 'カード必要', 'Phải mua đồ': '要購入', 'Mất phí': '有料', 'Của bạn': '自分の部屋',
    'Không có': 'なし', 'Ít': '少ない', 'Có': 'あり', 'Nhiều': '多い', 'Vừa đủ': '普通', 'Vừa phải': '普通', 'Ồn': 'うるさい', 'Vắng': '空いている', 'Vừa': 'やや混雑', 'Đông': '混雑',
    'buổi sáng': '午前', 'buổi trưa': '昼', 'buổi chiều': '午後', 'Có phí': '有料', 'Có ổ điện': 'コンセントあり', 'Trong nhà': '屋内',
    'Mở cả ngày': '終日利用可', 'Mở 24/7': '24時間営業',
    'Miễn phí · sảnh, hành lang, phòng học trống': '無料・ロビー、廊下、空き教室', 'Miễn phí · cần thẻ sinh viên / thẻ bạn đọc': '無料・学生証または利用カードが必要',
    'Miễn phí · ngoài trời': '無料・屋外', 'Miễn phí · khu thể thao chung': '無料・共用スポーツエリア', 'Gọi ít nhất 1 đồ uống': 'ドリンク1杯以上の注文', 'Mua đồ uống': '飲み物の購入',
    'Mua suất ăn / đồ uống': '食事・飲み物の購入', 'Gọi món': '料理の注文', 'Mua đồ mang đi · ít chỗ ngồi': '持ち帰り中心・座席少なめ', 'Mua nước tại máy': '自販機で購入',
    'Vào tự do · ăn uống tính tiền': '入場自由・飲食は有料', 'Phòng KTX của bạn': '自分の寮の部屋', 'Cần vé / thẻ bơi': 'チケット・会員証が必要',
    // nhãn đánh giá
    'Có chỗ ngồi': '座席あり', 'Rẻ': '安い', 'Mát': '涼しい', 'Wifi tốt': 'Wi-Fi良好', 'Sạch sẽ': '清潔',

    // ── Tên địa điểm ──
    'Khối nối D3-5': 'D3-5 連絡棟', 'Nhà B1 (Trường CNTT & Truyền thông)': 'B1棟（情報通信技術学部）',
    'Thư viện Tạ Quang Bửu': 'Tạ Quang Bửu 図書館', 'Thư viện TQB': 'TQB図書館', 'Thư viện Hà Nội': 'ハノイ図書館', 'Thư viện HN': 'ハノイ図書館',
    'Hồ Tiền': 'Tiền 湖', 'Quảng trường C1 & đài phun nước': 'C1広場と噴水', 'Quảng trường C1': 'C1広場', 'Quảng trường Tạ Quang Bửu': 'Tạ Quang Bửu 広場', 'QT Tạ Quang Bửu': 'Tạ Quang Bửu 広場',
    'Quảng trường ngã 5': '五差路広場', 'Ngã 5': '五差路広場', 'Quảng trường Trần Đại Nghĩa': 'Trần Đại Nghĩa 広場', 'QT Trần Đại Nghĩa': 'Trần Đại Nghĩa 広場',
    'Ghế đá giữa D6 – D8': 'D6〜D8間のベンチ', 'Ghế đá D6–D8': 'D6〜D8ベンチ',
    'Sân vận động & đường chạy Bách Khoa': 'Bách Khoa 競技場・トラック', 'Sân vận động': '競技場', 'Nhà thi đấu Bách Khoa': 'Bách Khoa 体育館', 'Nhà thi đấu': '体育館',
    'Bể bơi Bách Khoa': 'Bách Khoa プール', 'Bể bơi': 'プール', 'Sân bóng rổ KTX Bách Khoa': '寮のバスケットコート', 'Sân bóng rổ': 'バスケットコート',
    'Khu tập thể dục ngoài trời B6': 'B6 屋外トレーニング場', 'Khu tập B6': 'B6トレーニング場',
    'Nhà ăn sinh viên quốc tế': '留学生食堂', 'Nhà ăn SV quốc tế': '留学生食堂', 'Nhà ăn A1-5': 'A1-5 食堂', 'Căng tin B5-9': 'B5-9 食堂',
    'Bún Ốc Chuối Đậu': 'Bún Ốc Chuối Đậu（タニシ麺）', 'Bún ốc': 'Bún ốc（タニシ麺）', 'Nhà hàng Hải Yến Bách Khoa': 'レストラン Hải Yến Bách Khoa',
    'Bánh Tráng Phú Cường (Bà Triệu)': 'Bánh Tráng Phú Cường（Bà Triệu）', 'Siêu thị mini Nam Phong': 'ミニスーパー Nam Phong',
    'Máy bán nước sảnh D3': 'D3ロビーの自販機', 'Máy nước D3': 'D3自販機', 'Máy bán nước Thư viện – D5': '図書館〜D5の自販機', 'Máy nước TV–D5': '図書館〜D5自販機',
    'Máy bán nước & vòi nước D7 – D9': 'D7〜D9の自販機・給水機', 'Máy nước D7–D9': 'D7〜D9自販機', 'Máy bán nước D6 – D8': 'D6〜D8の自販機', 'Máy nước D6–D8': 'D6〜D8自販機',
    'Máy bán nước C10': 'C10の自販機', 'Máy nước C10': 'C10自販機',
    'Công viên Thống Nhất': 'Thống Nhất 公園', 'CV Thống Nhất': 'Thống Nhất 公園', 'Bờ Hồ Bảy Mẫu': 'Bảy Mẫu 湖畔', 'Hồ Bảy Mẫu': 'Bảy Mẫu 湖',
    'Vườn hoa Kim Liên': 'Kim Liên 庭園', 'VH Kim Liên': 'Kim Liên 庭園', 'Hồ Kim Liên': 'Kim Liên 湖', 'Hồ Thanh Nhàn': 'Thanh Nhàn 湖',
    'Công viên Võ Thị Sáu': 'Võ Thị Sáu 公園', 'CV Võ Thị Sáu': 'Võ Thị Sáu 公園', 'Vườn hoa ĐH Kinh tế Quốc dân': '国民経済大学の庭園', 'VH Kinh tế QD': '国民経済大学の庭園',
    'Hồ Thiền Quang': 'Thiền Quang 湖', 'Vườn hoa Đàn Nam': 'Đàn Nam 庭園', 'VH Đàn Nam': 'Đàn Nam 庭園', 'TTTM Chợ Mơ': 'Chợ Mơ ショッピングセンター',

    // ── Mô tả, mẹo (js/data.js) ──
    'Có máy bán nước tự động ngay sảnh D3.': 'D3のロビーに自動販売機があります。',
    'Khối nối giữa D3 và D5, sảnh rộng, thường đông sinh viên ngồi chờ giữa giờ. Chưa có dữ liệu từng phòng.': 'D3とD5をつなぐ棟。ロビーが広く、授業の合間は学生でにぎわいます。教室ごとのデータはまだありません。',
    'Có dãy ghế đá giữa D6 và D8 nếu muốn ra ngoài trời.': '外に出たいときは、D6とD8の間にベンチがあります。',
    'Tòa cao 11 tầng — tầng cao thường vắng hơn.': '11階建てで、上の階ほど空いています。',
    'Có vòi nước uống và máy bán nước giữa D7 và D9.': 'D7とD9の間に給水機と自動販売機があります。',
    'Ngay cạnh Quảng trường C1 và đài phun nước.': 'C1広場と噴水のすぐ隣です。',
    'Thư viện trung tâm 10 tầng của trường, nhiều khu tự học yên tĩnh — hợp để chợp mắt nhẹ, đọc tài liệu hoặc làm bài.': '10階建ての大学中央図書館。静かな自習エリアが多く、軽い仮眠、読書、課題に向いています。',
    'Nhớ mang thẻ sinh viên để qua cổng thư viện.': '入館には学生証が必要です。',
    'Không gian số cạnh Trung tâm Sáng tạo & Khởi nghiệp sinh viên, gần Hồ Tiền — hợp để làm việc nhóm nhỏ.': '学生イノベーション・起業センターの隣、Tiền 湖の近くにあるデジタルスペース。少人数のグループ作業に向いています。',
    'Thư viện công cộng của thành phố trên phố Trần Hưng Đạo, có phòng đọc yên tĩnh.': 'Trần Hưng Đạo 通りにある市立図書館。静かな閲覧室があります。',
    'Hồ nước giữa khuôn viên, nhiều bóng cây và ghế đá quanh hồ — hợp để thả lỏng hoặc đi dạo một vòng.': 'キャンパス中央の湖。木陰とベンチが多く、くつろいだり一周散歩したりするのに最適です。',
    'Quảng trường trước tòa C1 với đài phun nước và rất nhiều dãy ghế đá, hay có sinh viên ngồi tụ tập.': '噴水と多くのベンチがあるC1棟前の広場。学生がよく集まります。',
    'Khoảng sân rộng trước thư viện, có ghế ngồi — điểm hẹn quen thuộc giữa các tòa D.': '図書館前の広い広場。座席があり、D棟の間の定番の待ち合わせ場所です。',
    'Khoảng sân giữa khu C và khu D, có hàng ghế đá dưới tán cây.': 'C地区とD地区の間の広場。木陰にベンチが並んでいます。',
    'Quảng trường phía tây khu C, thoáng và ít người hơn quảng trường C1.': 'C地区西側の広場。開放的で、C1広場より人が少なめです。',
    'Cụm ghế đá giữa hai tòa D6 và D8, khá yên tĩnh khi đang trong giờ học.': 'D6棟とD8棟の間のベンチ。授業中はかなり静かです。',
    'Đường chạy và sân bóng phía nam trường — đi bộ vài vòng cho tỉnh táo.': '大学南側のトラックとサッカー場。何周か歩けば頭がすっきりします。',
    'Nhà thi đấu trong nhà (ngõ 40 Tạ Quang Bửu), hợp để vận động nhẹ cùng bạn bè.': '屋内体育館（Tạ Quang Bửu 40番路地）。友達と軽く体を動かすのに向いています。',
    'Bể bơi của trường — chỉ đáng đi khi bạn có nhiều thời gian.': '大学のプール。時間に余裕があるときにおすすめです。',
    'Cần vé/thẻ bơi và đồ bơi; tính thêm thời gian thay đồ.': 'チケットか会員証と水着が必要です。着替えの時間も考慮してください。',
    'Sân bóng rổ ngoài trời cạnh dãy KTX B7 – B8, có ghế ngồi xung quanh.': '寮B7〜B8横の屋外バスケットコート。周りに座席があります。',
    'Khu dụng cụ tập thể dục ngoài trời gần KTX B6 – B9.': '寮B6〜B9近くの屋外トレーニング器具エリア。',
    'Quán cà phê chuỗi ngay trên phố Trần Đại Nghĩa đoạn qua trường, có chỗ ngồi trong nhà.': '大学沿いの Trần Đại Nghĩa 通りにあるチェーンカフェ。店内席があります。',
    'Quán cà phê nhỏ trên phố Trần Đại Nghĩa, cạnh khu KTX.': 'Trần Đại Nghĩa 通り、寮の隣にある小さなカフェ。',
    'Quán cà phê trên phố Trần Đại Nghĩa, gần Cafe Mộc.': 'Trần Đại Nghĩa 通り、Cafe Mộc 近くのカフェ。',
    'Quán cà phê góc phố Trần Đại Nghĩa, gần cổng khu C.': 'Trần Đại Nghĩa 通りの角、C地区の門近くのカフェ。',
    'Quán cà phê trên phố Trần Đại Nghĩa đoạn gần Lê Thanh Nghị.': 'Trần Đại Nghĩa 通り、Lê Thanh Nghị 近くのカフェ。',
    'Quán cà phê chuỗi phía đông trường, không gian rộng, hợp mở laptop.': '大学東側のチェーンカフェ。広々としていてPC作業に向いています。',
    'Quán cà phê chuỗi phía nam trường, trên phố Trần Đại Nghĩa.': '大学南側、Trần Đại Nghĩa 通りのチェーンカフェ。',
    'Quán cà phê chuỗi trên phố Lê Thanh Nghị.': 'Lê Thanh Nghị 通りのチェーンカフェ。',
    'Quán đồ uống trên đường Đại Cồ Việt, đối diện khu C.': 'C地区の向かい、Đại Cồ Việt 通りのドリンク店。',
    'Quán cà phê trên phố Bà Triệu.': 'Bà Triệu 通りのカフェ。',
    'Quán cà phê trong ngõ 55 Vân Hồ 2, khá yên.': 'Vân Hồ 2 の55番路地にある静かなカフェ。',
    'Quán cà phê chuỗi gần ngã tư Kim Liên.': 'Kim Liên 交差点近くのチェーンカフェ。',
    'Quán cà phê trên phố Hoa Lư.': 'Hoa Lư 通りのカフェ。',
    'Kem và trà sữa giá sinh viên, mua mang đi nhanh.': '学生価格のアイスとミルクティー。すぐ持ち帰れます。',
    'Trà sữa trên phố Trần Đại Nghĩa.': 'Trần Đại Nghĩa 通りのミルクティー店。',
    'Nhà ăn trong khu KTX, cơm suất cho sinh viên.': '寮エリア内の食堂。学生向けの定食があります。',
    'Nhà ăn trên phố Tạ Quang Bửu, phía đông trường.': '大学東側、Tạ Quang Bửu 通りの食堂。',
    'Căng tin giữa dãy KTX B5 và B9, có đồ ăn và nước.': '寮B5とB9の間の食堂。食べ物と飲み物があります。',
    'Quán bún trên phố Trần Đại Nghĩa.': 'Trần Đại Nghĩa 通りの麺料理店。',
    'Quán ăn trên phố Trần Đại Nghĩa, gần Lê Thanh Nghị.': 'Trần Đại Nghĩa 通り、Lê Thanh Nghị 近くの飲食店。',
    'Đồ ăn nhanh, có chỗ ngồi máy lạnh.': 'ファストフード店。冷房の効いた席があります。',
    'Gà rán, đồ ăn nhanh trên phố Lê Thanh Nghị.': 'Lê Thanh Nghị 通りのフライドチキン・ファストフード店。',
    'Nhà hàng hải sản cạnh khu D2 — hợp khi đi ăn nhóm và có nhiều thời gian.': 'D2横のシーフードレストラン。グループで時間に余裕があるときに。',
    'Quán bánh tráng cuốn trên phố Bà Triệu.': 'Bà Triệu 通りのライスペーパー巻き専門店。',
    'Cửa hàng tiện lợi gần D7 – D9: nước, đồ ăn nhẹ.': 'D7〜D9近くのコンビニ。飲み物と軽食。',
    'Cửa hàng tự chọn gần nhà B1.': 'B1棟近くのセルフ式ショップ。', 'Siêu thị mini trong khu KTX.': '寮エリア内のミニスーパー。',
    'Cửa hàng tiện lợi, có vài chỗ ngồi ăn nhanh.': 'コンビニ。イートイン席が少しあります。',
    'Cửa hàng tiện lợi trong ngõ 37 Lê Thanh Nghị.': 'Lê Thanh Nghị 37番路地のコンビニ。', 'Siêu thị mini trên phố Lê Thanh Nghị.': 'Lê Thanh Nghị 通りのミニスーパー。',
    'Máy bán nước tự động ở sảnh tòa D3.': 'D3棟ロビーの自動販売機。', 'Máy bán nước giữa thư viện Tạ Quang Bửu và tòa D5.': 'Tạ Quang Bửu 図書館とD5棟の間の自動販売機。',
    'Máy bán nước tự động và vòi nước uống giữa D7 và D9.': 'D7とD9の間の自動販売機と給水機。', 'Máy bán nước gần cụm ghế đá D6 – D8.': 'D6〜D8のベンチ近くの自動販売機。', 'Máy bán nước gần tòa C10.': 'C10棟近くの自動販売機。',
    'Công viên lớn phía bắc trường (qua đường Đại Cồ Việt), nhiều cây xanh, ghế đá và đường dạo.': '大学北側（Đại Cồ Việt 通りの向こう）の大きな公園。緑とベンチ、散歩道が豊富です。',
    'Hồ lớn trong Công viên Thống Nhất, đi dạo quanh bờ rất mát.': 'Thống Nhất 公園内の大きな湖。湖畔の散歩は涼しくて快適です。',
    'Vườn hoa nhỏ gần ngã tư Kim Liên, có ghế ngồi.': 'Kim Liên 交差点近くの小さな庭園。座席があります。',
    'Hồ trong khu tập thể Kim Liên, có đường đi dạo quanh hồ.': 'Kim Liên 団地内の湖。周囲に散歩道があります。',
    'Hồ phía đông trường, có đường dạo bộ.': '大学東側の湖。散歩道があります。', 'Công viên nhỏ trên phố Võ Thị Sáu.': 'Võ Thị Sáu 通りの小さな公園。',
    'Vườn hoa trong khuôn viên NEU, phía nam phố Lê Thanh Nghị.': 'Lê Thanh Nghị 通りの南、国民経済大学（NEU）構内の庭園。',
    'Hồ phía bắc Công viên Thống Nhất, đi dạo quanh hồ.': 'Thống Nhất 公園の北にある湖。周囲を散歩できます。', 'Vườn hoa nhỏ gần phố Bà Triệu.': 'Bà Triệu 通り近くの小さな庭園。',
    'Trung tâm thương mại có khu ẩm thực, quán cà phê, máy lạnh.': 'フードコートとカフェがある、冷房完備のショッピングモール。',
    'Trung tâm thương mại phía tây, nhiều quán ăn và đồ uống.': '西側のショッピングモール。飲食店が豊富です。', 'Trung tâm thương mại & chợ, nhiều hàng ăn.': '市場を併設したショッピングセンター。食べ物の店が多くあります。',

    // ── Khảo sát (js/survey.js) ──
    'Miễn phí · sảnh tầng 1 và hành lang các tầng': '無料・1階ロビーと各階の廊下',
    'Có máy bán nước ngay sảnh tầng 1; tầng 3–4 có nhiều phòng trống giữa ca.': '1階ロビーに自販機あり。3〜4階は授業の合間に空き教室が多くあります。',
    'Miễn phí · có mái che nối giữa D3 và D5': '無料・D3とD5をつなぐ屋根付き',
    'Sảnh rộng có mái che nắng mưa; giờ giao ca 11:30–12:30 khá đông.': '日差しと雨をしのげる広いロビー。入れ替わりの11:30〜12:30は混雑します。',
    'Miễn phí · sảnh và phòng học trống': '無料・ロビーと空き教室',
    'Hành lang thoáng và ít người hơn D3; sát cụm ghế đá D6–D8.': '廊下は風通しがよく、D3より人が少なめ。D6〜D8のベンチのすぐ近くです。',
    'Miễn phí · sảnh rộng có ghế chờ và vòi nước gần D7–D9': '無料・待合席のある広いロビー、D7〜D9近くに給水機', 'Tòa mới': '新しい棟です',
    'Miễn phí · sảnh và hành lang có mái che': '無料・ロビーと屋根付き廊下', 'Tòa nhà trung tâm khu C': 'C地区の中心となる棟です', 'Miễn phí · sảnh và hành lang khu C': '無料・C地区のロビーと廊下',
    'Khá yên tĩnh giữa giờ học; thuận tiện cho các lớp khu C1–C2–C9.': '授業中はかなり静か。C1・C2・C9の授業に便利です。', 'Miễn phí · sảnh và phòng trống': '無料・ロビーと空き教室',
    'Gần C1 và C4; hành lang có mái che nối sang khu C lân cận.': 'C1とC4の近く。屋根付き廊下で隣のC棟につながっています。', 'Miễn phí · hành lang rộng thoáng': '無料・広く開放的な廊下',
    'Ít người qua lại hơn khu D; gần Quảng trường ngã 5.': 'D地区より人通りが少なめ。五差路広場の近くです。', 'Miễn phí · hành lang yên tĩnh': '無料・静かな廊下',
    'Rất yên tĩnh vào buổi sáng và trưa; gần Quảng trường Trần Đại Nghĩa.': '午前と昼はとても静か。Trần Đại Nghĩa 広場の近くです。', 'Miễn phí · sảnh tầng 1 gần máy bán nước': '無料・自販機近くの1階ロビー',
    'Tiện mua nước ở máy bán nước ngay cạnh; nối nhanh giữa khu C và khu D.': 'すぐ隣の自販機で飲み物が買えます。C地区とD地区の行き来に便利です。',
    'Miễn phí · sảnh và khu tự học hành lang (đông buổi trưa)': '無料・ロビーと廊下の自習エリア（昼は混雑）',
    'Trường CNTT&TT có nhiều ổ điện ở sảnh tầng 1–2; buổi trưa thường kín chỗ nên ưu tiên Plan B gần đó.': '情報通信技術学部の棟で、1〜2階ロビーにコンセントが豊富。昼は満席が多いので、近くのプランBがおすすめです。',
    'Miễn phí · sảnh tầng 1 thoáng mát': '無料・風通しのよい1階ロビー',
    'Buổi trưa sinh viên học tiếng Anh/Thể chất ngồi chờ khá đông; sang TCH Tạ Quang Bửu hoặc Nhà ăn A1-5 rất gần.': '昼は英語や体育の授業を待つ学生で混みます。TCH Tạ Quang Bửu や A1-5 食堂がすぐ近くです。',
    'Miễn phí · cần thẻ sinh viên HUST để qua cổng': '無料・入館にはHUSTの学生証が必要',
    'Thư viện nghỉ trưa 11:30–13:30 (thực tế khác Google Maps); tầng 3–4 nhiều ổ điện và rất yên tĩnh.': '11:30〜13:30は昼休みで閉館（Googleマップの表示と異なります）。3〜4階はコンセントが多く、とても静かです。',
    'Miễn phí · có điều hòa và bàn làm việc nhóm': '無料・エアコンとグループ用テーブルあり', 'Nghỉ trưa 11:30–13:30; có ổ điện ở hầu hết bàn dài': '11:30〜13:30は昼休み。長テーブルのほとんどにコンセントがあります',
    'Miễn phí · ghế đá dưới tán cây quanh hồ': '無料・湖の周りの木陰のベンチ', 'Rất thoáng mát nhờ nhiều bóng cây; buổi chiều mát mẻ': '木陰が多くとても涼しい。午後も快適です',
    'Miễn phí · nhiều dãy ghế đá ngoài trời': '無料・屋外ベンチ多数', 'Rất nhiều ghế đá dưới bóng cây': '木陰にたくさんのベンチがあります',
    'Miễn phí · dãy ghế đá dưới tán cây giữa khu C và D': '無料・C地区とD地区の間の木陰のベンチ', 'Vị trí trung tâm nối khu C và D; tiện nghỉ nhanh 10–15 phút.': 'C地区とD地区をつなぐ中心地。10〜15分の短い休憩に便利です。',
    'Miễn phí · cụm ghế đá thoáng mát có bóng cây': '無料・木陰の涼しいベンチ', 'Rất yên tĩnh ngay cả giờ nghỉ trưa; sát máy bán nước D6–D8.': '昼休みでもとても静か。D6〜D8の自販機のすぐ近くです。',
    'Gọi từ 1 đồ uống · có điều hòa và wifi': 'ドリンク1杯から・エアコンとWi-Fiあり',
    'Ngay sát cổng Trần Đại Nghĩa; tầng 2 rộng nhưng giờ trưa 11:30–13:30 thường đông.': 'Trần Đại Nghĩa 門のすぐそば。2階は広いですが、昼の11:30〜13:30は混みがちです。',
    'Gọi 1 đồ uống giá sinh viên · wifi ổn định': '学生価格のドリンク1杯・安定したWi-Fi', 'Giá mềm hơn chuỗi lớn': '大手チェーンより手頃です',
    'Gọi 1 đồ uống · bàn dài có ổ điện và điều hòa': 'ドリンク1杯・コンセント付き長テーブルとエアコン', 'Không gian rộng': '広々としています',
    'Cơm suất và đồ uống giá sinh viên': '学生価格の定食と飲み物', 'Nghỉ chiều từ 14:00–16:30; rất đông từ 11:45–12:45 nhưng phục vụ nhanh': '14:00〜16:30は休業。11:45〜12:45は大変混みますが、提供は早いです',
    'Đồ ăn nhanh và nước uống giá sinh viên': '学生価格の軽食と飲み物', 'Nằm giữa khu KTX B5–B9; buổi trưa đông nhưng có chỗ ngồi rộng': '寮B5〜B9の間。昼は混みますが座席は広めです',

    // ── Đánh giá của Nhóm khảo sát (js/seed-reviews.js) ──
    'Tầng 3 và tầng 4 rất yên tĩnh, điều hòa mát, nhiều bàn có ổ điện sát tường. Nhớ mang thẻ sinh viên để quẹt cổng.': '3階と4階はとても静かで冷房も効いており、壁際にコンセント付きの机がたくさんあります。入館用の学生証を忘れずに。',
    'Lưu ý thư viện đóng cửa nghỉ trưa 11:30–13:30 (khác giờ ghi trên Google Maps). Mùa thi nên đi sớm để chọn chỗ có ổ cắm.': '11:30〜13:30は昼休みで閉館です（Googleマップの時間と異なります）。試験期間はコンセント席を取るため早めに行きましょう。',
    'Bàn rộng, gần như chỗ nào cũng có ổ điện, mở laptop ôn bài hoặc làm việc nhóm nhỏ rất ổn. Miễn phí vào cửa.': '机が広く、ほぼどこにでもコンセントがあります。PCでの復習や少人数の作業に最適。入場無料です。',
    'Giờ nghỉ trưa đóng từ 11:30–13:30. Buổi chiều tầm 14h–16h khá đông nhóm học chung nhưng vẫn xoay được ghế.': '11:30〜13:30は昼休みで閉まります。14時〜16時はグループ学習で混みますが、席は見つかります。',
    'Sảnh tầng 1 thoáng, có ngay máy bán nước tự động. Nếu có 20–30 phút giữa ca, lên tầng 3–4 hay có phòng trống mát.': '1階ロビーは開放的で自販機もあります。20〜30分あるなら、3〜4階に涼しい空き教室がよくあります。',
    'Vị trí trung tâm khu D nên đi sang Thư viện TQB hay D5 đều mất 1–2 phút, tiện nghỉ ngắn không lo trễ tiết.': 'D地区の中心にあり、TQB図書館やD5まで1〜2分。授業に遅れる心配なく短く休めます。',
    'Có mái che nối liền D3 và D5 nên mưa nắng đều ngồi được. Gió lùa khá mát, hợp ngồi nói chuyện cùng bạn giữa giờ.': 'D3とD5をつなぐ屋根があり、雨でも晴れでも座れます。風が通って涼しく、友達とのおしゃべりに向いています。',
    'Khoảng 11:30–12:30 sinh viên ra vào rất đông, hơi ồn nếu muốn ngủ trưa nhưng ngồi chờ vào lớp thì tiện.': '11:30〜12:30は人の出入りが多く、昼寝には少しうるさいですが、授業待ちには便利です。',
    'Tòa mới nên hành lang sạch và rộng, có ghế chờ và vòi nước uống miễn phí đoạn giữa D7–D9.': '新しい棟なので廊下が清潔で広く、D7〜D9の間に待合席と無料の給水機があります。',
    'Đi bộ sang Thư viện TQB chỉ khoảng 1 phút. Nếu tiết sau ở D9 thì ngồi nghỉ ngay đây rất đỡ mất sức.': 'TQB図書館まで徒歩約1分。次の授業がD9なら、ここで休むのが楽です。',
    'Hành lang khu C1 dày tường nên khá mát kể cả buổi trưa, ít ồn ào. Có mái che nối sang các tòa khu C.': 'C1の廊下は壁が厚く、昼でも涼しくて静かです。屋根付き通路で他のC棟につながっています。',
    'Ngồi nghỉ ở hành lang tầng 2 rất yên, muốn hóng gió thì bước ra Quảng trường C1 ngay trước mặt.': '2階の廊下はとても静か。風に当たりたければ目の前のC1広場へ。',
    'Khu vực ít sinh viên qua lại hơn khu D, dễ tìm góc yên tĩnh để ôn bài nhanh trước giờ vào lớp.': 'D地区より学生の往来が少なく、授業前にさっと復習できる静かな場所が見つかります。',
    'Ổ điện ở hành lang hơi ít nên nên sạc sẵn pin nếu định mở laptop, nhưng ngồi nghỉ 15–20 phút thì rất ổn.': '廊下のコンセントは少なめなので、PCを使うなら充電しておきましょう。15〜20分の休憩には十分です。',
    'Sảnh tầng 1 và hành lang tầng 2 có nhiều ổ điện, dân CNTT hay ngồi code giữa ca.': '1階ロビーと2階の廊下にコンセントが多く、IT系の学生が授業の合間によくコードを書いています。',
    'Buổi trưa 11:30–13:00 cực kỳ dễ kín chỗ; nếu hết bàn có thể đi bộ 3 phút sang The Coffee House Tạ Quang Bửu hoặc Nhà ăn A1-5.': '昼の11:30〜13:00はすぐ満席になります。空いていなければ、徒歩3分の The Coffee House Tạ Quang Bửu か A1-5 食堂へ。',
    'Sảnh tầng 1 khá thoáng, tiện cho sinh viên học các lớp ở TC hoặc gần Nhà thi đấu nghỉ chân.': '1階ロビーは開放的で、TCや体育館近くで授業がある学生の休憩に便利です。',
    'Đầu giờ chiều và trưa khá đông sinh viên ngồi chờ lớp, nên cân nhắc đi sang TCH Tạ Quang Bửu nếu rảnh trên 30 phút.': '昼と午後の早い時間は授業待ちの学生で混みます。30分以上空いているなら TCH Tạ Quang Bửu も検討を。',
    'Nhiều cây xanh và ghế đá quanh hồ, gió mát rượi. Đi dạo một vòng hoặc ngồi hóng gió 15 phút rất tỉnh táo.': '湖の周りは緑とベンチが多く、風が爽やか。一周散歩するか15分座るだけで頭がすっきりします。',
    'Không có ổ điện và ngoài trời nên tránh lúc mưa hoặc nắng gắt; buổi sáng và chiều muộn là đẹp nhất.': 'コンセントがなく屋外なので、雨や強い日差しのときは避けましょう。朝と夕方が一番きれいです。',
    'Rất nhiều hàng ghế đá dưới tán cây, hiếm khi hết chỗ. Hợp ngồi trò chuyện nhóm bạn giữa giờ.': '木陰にベンチがたくさんあり、満席になることはまれ。友達とのおしゃべりに最適です。',
    'Buổi sáng khá vắng và mát, trời đột ngột mưa thì chạy vào sảnh C1 ngay sát bên.': '朝は空いていて涼しいです。急な雨のときは、すぐ隣のC1ロビーに入れます。',
    'Ngay đối diện cổng Trần Đại Nghĩa, đi từ D3 chỉ mất 2 phút. Điều hòa mát sâu, hợp nghỉ trưa dài 45–60 phút.': 'Trần Đại Nghĩa 門の真向かいで、D3から2分。冷房がよく効いており、45〜60分の長めの昼休みに向いています。',
    'Giá đồ uống 35k–65k, giờ trưa hơi ồn và đông; nếu muốn yên và rẻ hơn có thể rẽ sang Cafe Mộc gần đó.': 'ドリンクは35,000〜65,000ドン。昼は少しうるさく混みます。静かで安い店がよければ、近くの Cafe Mộc へ。',
    'Không gian rộng rãi, bàn dài nhiều ổ cắm, wifi ổn định. Rất hợp để chạy deadline khi nhà B1 hết chỗ.': '広々としていて、長テーブルにコンセントが多く、Wi-Fiも安定。B1棟が満席のとき、締め切り前の作業に最適です。',
    'Mở 07:00–22:00, đồ uống từ 35k–60k, ít chen chúc hơn Highlands vào khung 12h trưa.': '営業は07:00〜22:00、ドリンクは35,000〜60,000ドン。正午ごろは Highlands より空いています。',
    'Đồ ăn và nước uống giá sinh viên (15k–35k), bàn ghế nhiều. Rất tiện cho các bạn học khu C hoặc ở KTX.': '学生価格（15,000〜35,000ドン）の食べ物と飲み物。席も多く、C地区の学生や寮生にとても便利です。',
    'Buổi trưa 11:45–12:45 khá đông và ồn, nhưng tầm 13h trở đi vắng hẳn, ngồi nghỉ ăn trưa thoải mái.': '昼の11:45〜12:45は混んでにぎやかですが、13時以降はぐっと空いて、ゆっくり昼食をとれます。',
    'Cơm suất 25k–40k phục vụ nhanh, gần ngay nhà B1 và TC. Có quạt mát, bàn rộng.': '定食は25,000〜40,000ドンで提供が早く、B1とTCのすぐ近く。扇風機があり、テーブルも広いです。',
    'Chú ý nhà ăn nghỉ giữa chiều từ 14:00–16:30. Buổi sáng ăn nhẹ rất vắng và nhanh.': '14:00〜16:30は休業なので注意。朝の軽食は空いていて早いです。',

    // ── Loại đường, lối đi có tên (js/router.js, js/paths.js) ──
    'lối đi bộ': '歩道', 'bậc thang': '階段', 'đường nội bộ': '構内道路', 'ngõ': '路地', 'vỉa hè': '道路脇の歩道',
    'Cầu vượt Đại Cồ Việt - Trần Khát Chân': 'Đại Cồ Việt - Trần Khát Chân 高架橋',
    'Hành lang có mái che D3 – D3-5 – D5': '屋根付き通路 D3〜D3-5〜D5', 'Hành lang có mái che D7 – D9': '屋根付き通路 D7〜D9', 'Lối đi bộ ven Hồ Tiền – D9': 'Tiền 湖沿いの歩道〜D9',
    'Sảnh có mái che Thư viện Tạ Quang Bửu': 'Tạ Quang Bửu 図書館の屋根付きロビー', 'Sảnh có mái che Nhà B1': 'B1棟の屋根付きロビー', 'Lối vào Nhà TC': 'TC棟への入口',
    'Lối đi bộ Nhà TC – Nhà thi đấu': 'TC棟〜体育館の歩道', 'Lối đi bộ Nhà TC – Sân vận động': 'TC棟〜競技場の歩道',
    'Hành lang có mái che C1 – C2 – C9': '屋根付き通路 C1〜C2〜C9', 'Hành lang có mái che C1 – C3 – C4 – C5 – C10': '屋根付き通路 C1〜C3〜C4〜C5〜C10',
  };

  // Chuỗi có phần thay đổi (số, tên) do các tệp khác tạo ra
  const TURN = {
    'Đi': '', 'Đi thẳng': 'そのまま直進し、', 'Rẽ phải': '右折して', 'Rẽ trái': '左折して',
    'Rẽ gắt phải': '鋭角に右折して', 'Rẽ gắt trái': '鋭角に左折して', 'Quay đầu': 'Uターンして',
  };
  const RULES = [
    [/^(Đi|Đi thẳng|Rẽ phải|Rẽ trái|Rẽ gắt phải|Rẽ gắt trái|Quay đầu)(?:, đi)? (\d+) m theo (.+)$/, (m) => TURN[m[1]] + t(m[3]) + 'を' + m[2] + ' m進む'],
    [/^Nghỉ ở sảnh, hành lang hoặc phòng học trống của (.+)\. Hiện chưa có dữ liệu từng phòng nên chỉ gợi ý theo tòa\.$/, (m) => t(m[1]) + 'のロビー、廊下、空き教室で休めます。教室ごとのデータはまだないため、棟単位でのご案内です。'],
    [/^(?:Tòa|Nhà) ([A-Z][\w-]*)$/, (m) => m[1] + '棟'],
    [/^Ký túc xá (.+)$/, (m) => '学生寮 ' + m[1]],
    [/^KTX (.+)$/, (m) => '寮 ' + m[1]],
    [/^Sắp đóng \((.+)\)$/, (m) => 'まもなく閉店（' + m[1] + '）'],
    [/^Đang đóng · mở lúc (.+)$/, (m) => '営業時間外・' + m[1] + 'に開店'],
    [/^Đang nghỉ trưa · mở lại (.+)$/, (m) => '昼休み中・' + m[1] + 'に再開'],
    [/^(\d+)k(?: – (\d+)k)?$/, (m) => m[1] + ',000' + (m[2] ? '〜' + m[2] + ',000' : '') + 'ドン'],
    [/^Bạn vừa báo nơi này rồi — báo lại sau (\d+) phút nhé\.$/, (m) => 'この場所は報告したばかりです。' + m[1] + '分後に再報告できます。'],
    [/^Lỗi máy chủ \((\d+)\)\.$/, (m) => 'サーバーエラー（' + m[1] + '）'],
    [/^(\d+|một) (phút|giờ|ngày|tuần|tháng|năm) trước$/, (m) => (m[1] === 'một' ? 1 : m[1]) + { 'phút': '分', 'giờ': '時間', 'ngày': '日', 'tuần': '週間', 'tháng': 'か月', 'năm': '年' }[m[2]] + '前'],
    [/^(?:Ngõ|Ngách|Hẻm) ([\d/]+) (?:(?:Phố|Đường|Ngõ) )?(.+)$/i, (m) => m[2] + ' ' + m[1] + '番路地'],
    [/^Ngõ (.+)$/, (m) => m[1] + ' 路地'],
    [/^(?:Phố|Đường) (.+)$/, (m) => m[1] + ' 通り'],
  ];

  const KEY = 'nghidau:lang';
  let lang = 'vi';
  try { if (localStorage.getItem(KEY) === '"ja"') lang = 'ja'; } catch (e) { /* bỏ qua */ }

  const has = (k) => Object.prototype.hasOwnProperty.call(JA, k);
  const ruled = new Map();
  function toJa(s) {
    if (has(s)) return JA[s];
    if (!ruled.has(s)) {
      if (ruled.size > 800) ruled.clear();
      let out = s;
      for (const [re, f] of RULES) { const m = re.exec(s); if (m) { out = f(m); break; } }
      ruled.set(s, out);
    }
    return ruled.get(s);
  }
  /** t('Đi {0} phút', 5) — {0}, {1}… được thay bằng các tham số theo thứ tự */
  function t(s) {
    if (s == null || s === '') return s;
    const out = lang === 'ja' ? toJa(String(s)) : String(s);
    if (arguments.length < 2) return out;
    const a = arguments;
    return out.replace(/\{(\d)\}/g, (_, i) => a[+i + 1]);
  }

  /* ── chữ có sẵn trong index.html: nhớ bản gốc rồi thay tại chỗ ── */
  const ATTRS = ['aria-label', 'title', 'placeholder', 'data-build'];
  const statics = [];
  function collect() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, k = n.nodeValue.trim();
      if (k && !/^(SCRIPT|NOSCRIPT|STYLE)$/.test(n.parentNode.nodeName)) statics.push({ k, set: (v) => { n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), () => v); } });
    }
    document.querySelectorAll(ATTRS.map((a) => '[' + a + ']').join(',')).forEach((el) => {
      for (const a of ATTRS) { const k = el.getAttribute(a); if (k) statics.push({ k, set: (v) => el.setAttribute(a, v) }); }
    });
    const title = document.title;
    statics.push({ k: title, set: (v) => { document.title = v; } });
  }
  function applyStatic() {
    document.documentElement.lang = lang;
    statics.forEach((x) => x.set(t(x.k)));
  }
  collect();
  if (lang !== 'vi') applyStatic();

  return {
    t,
    get lang() { return lang; },
    setLang(l) {
      lang = l === 'ja' ? 'ja' : 'vi';
      try { localStorage.setItem(KEY, JSON.stringify(lang)); } catch (e) { /* bỏ qua */ }
      applyStatic();
    },
  };
})();
