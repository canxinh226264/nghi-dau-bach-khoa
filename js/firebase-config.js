/* Cấu hình Firebase cho chức năng đánh giá & mức đông.
 *
 * Để null: đánh giá chỉ lưu trên trình duyệt đang dùng (chế độ chạy thử).
 * Để mọi người thấy đánh giá của nhau:
 *   1. Tạo project trên https://console.firebase.google.com, thêm một Web app.
 *   2. Bật Authentication → Sign-in method → Anonymous.
 *   3. Tạo Firestore Database và Storage.
 *   4. Dán cấu hình của Web app vào đây, ví dụ:
 *        window.FIREBASE_CONFIG = {
 *          apiKey: '…', authDomain: '….firebaseapp.com', projectId: '…',
 *          storageBucket: '….appspot.com', messagingSenderId: '…', appId: '…',
 *        };
 *   5. Triển khai quy tắc bảo mật: firebase deploy --only firestore,storage  (xem README)
 */
window.FIREBASE_CONFIG = null;
