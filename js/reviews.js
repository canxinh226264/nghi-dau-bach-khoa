/* Đánh giá kèm ảnh & tình trạng đông (chức năng ③).
 *
 * Hai chế độ lưu trữ, cùng một API:
 *  - "firebase": khi js/firebase-config.js có cấu hình → Firestore + Storage + đăng nhập ẩn danh.
 *    Mọi người dùng thấy đánh giá / báo cáo của nhau, cập nhật theo thời gian thực.
 *  - "local" (mặc định khi chưa cấu hình): lưu trong localStorage của trình duyệt này — để chạy thử / demo.
 *
 * Bản ghi đánh giá: { id, placeId, rating 1-5, tags[], comment ≤300, crowd 1-3|null, photo url|null,
 *                     uid, t (ms), day 'YYYYMMDD', flags[uid] }
 * Bản ghi mức đông: { id, placeId, level 1-3, uid, t }
 * Giới hạn: 1 đánh giá / địa điểm / ngày; 1 báo mức đông / địa điểm / 15 phút (mỗi máy).
 */
window.Reviews = (function () {
  'use strict';

  const CFG = window.FIREBASE_CONFIG || null;
  const FB_VER = '10.14.1';
  const CROWD_WINDOW = 60 * 60 * 1000;   // mức đông "lúc này" = báo cáo trong 60 phút gần nhất
  const CROWD_GAP = 15 * 60 * 1000;      // mỗi máy báo lại sau 15 phút
  const HIDE_AT = 3;                     // ≥ 3 lượt báo cáo thì ẩn đánh giá
  const MAX_COMMENT = 300;

  const TAGS = ['Yên tĩnh', 'Có ổ điện', 'Có chỗ ngồi', 'Rẻ', 'Mát', 'Đông', 'Wifi tốt', 'Sạch sẽ'];

  const S = { mode: CFG ? 'firebase' : 'local', ready: false, uid: null, reviews: [], crowd: [], error: null };
  const subs = new Set();
  const emit = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

  const ls = {
    get(k, d) { try { const v = localStorage.getItem('nghidau:rv:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { localStorage.setItem('nghidau:rv:' + k, JSON.stringify(v)); },   // có thể ném lỗi khi đầy bộ nhớ
  };
  const ymd = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const myFlags = new Set(ls.get('myflags', []));

  /* ── nén ảnh ở trình duyệt: cạnh dài ≤ maxSide, JPEG ── */
  async function compressImage(file, maxSide, quality) {
    maxSide = maxSide || 1280;
    quality = quality || 0.7;
    let src, w, h;
    if (window.createImageBitmap) {
      try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { src = null; }
    }
    if (!src) {
      src = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('Không đọc được ảnh này.'));
        img.src = URL.createObjectURL(file);
      });
    }
    w = src.width; h = src.height;
    const k = Math.min(1, maxSide / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    if (src.close) src.close();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Không nén được ảnh.'))), 'image/jpeg', quality));
  }
  const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

  /* ── tra cứu ── */
  const visible = (r) => !myFlags.has(r.id) && (r.flags || []).length < HIDE_AT;

  function list(placeId) {
    return S.reviews.filter((r) => r.placeId === placeId && visible(r)).sort((a, b) => b.t - a.t);
  }
  const sumCache = new Map();
  function summary(placeId) {
    if (!sumCache.has(placeId)) {
      const rs = list(placeId);
      sumCache.set(placeId, rs.length ? { avg: rs.reduce((s, r) => s + r.rating, 0) / rs.length, count: rs.length } : { avg: 0, count: 0 });
    }
    return sumCache.get(placeId);
  }
  /** mức đông lúc này: mức được báo nhiều nhất trong 60 phút (hòa thì lấy báo cáo mới nhất) */
  function crowdNow(placeId, now) {
    now = now || Date.now();
    const rs = S.crowd.filter((c) => c.placeId === placeId && now - c.t < CROWD_WINDOW)
      .concat(S.reviews.filter((r) => r.placeId === placeId && r.crowd && now - r.t < CROWD_WINDOW && visible(r)).map((r) => ({ level: r.crowd, t: r.t })));
    if (!rs.length) return null;
    rs.sort((a, b) => b.t - a.t);
    const cnt = { 1: 0, 2: 0, 3: 0 };
    rs.forEach((c) => cnt[c.level]++);
    let level = rs[0].level;
    for (const l of [1, 2, 3]) if (cnt[l] > cnt[level]) level = l;
    return { level, n: rs.length, minsAgo: Math.max(0, Math.round((now - rs[0].t) / 60000)) };
  }
  function canReview(placeId) {
    const today = ymd(new Date());
    const done = S.reviews.some((r) => r.placeId === placeId && r.uid === S.uid && r.day === today);
    return done ? { ok: false, reason: 'Hôm nay bạn đã đánh giá nơi này rồi — mai quay lại nhé.' } : { ok: true };
  }
  function canCrowd(placeId) {
    const mine = S.crowd.filter((c) => c.placeId === placeId && c.uid === S.uid).sort((a, b) => b.t - a.t)[0];
    if (!mine) return { ok: true };
    const wait = CROWD_GAP - (Date.now() - mine.t);
    return wait > 0 ? { ok: false, waitMin: Math.ceil(wait / 60000), level: mine.level } : { ok: true };
  }
  function changed() { sumCache.clear(); emit(); }

  /* ── chế độ local ── */
  const local = {
    init() {
      S.uid = ls.get('uid', null);
      if (!S.uid) { S.uid = 'local-' + rid(); try { ls.set('uid', S.uid); } catch (e) { /* bỏ qua */ } }
      this.load();
      addEventListener('storage', (e) => { if (e.key && e.key.startsWith('nghidau:rv:')) { this.load(); changed(); } });
    },
    load() {
      S.reviews = ls.get('reviews', []);
      S.crowd = ls.get('crowd', []).filter((c) => Date.now() - c.t < 6 * 3600 * 1000);
    },
    async addReview(rec, photo, onProgress) {
      if (photo) {
        onProgress && onProgress(0.3);
        const small = await compressImage(photo, 900, 0.62);   // nhỏ hơn để vừa bộ nhớ trình duyệt
        rec.photo = await blobToDataURL(small);
        onProgress && onProgress(0.9);
      }
      const all = ls.get('reviews', []);
      all.push(rec);
      try { ls.set('reviews', all); }
      catch (e) { throw new Error('Bộ nhớ trình duyệt đã đầy — thử đăng lại mà không kèm ảnh.'); }
      S.reviews = all;
    },
    async reportCrowd(rec) {
      const all = ls.get('crowd', []).filter((c) => Date.now() - c.t < 6 * 3600 * 1000);
      all.push(rec);
      ls.set('crowd', all);
      S.crowd = all;
    },
    async flag(id) {
      const all = ls.get('reviews', []);
      const r = all.find((x) => x.id === id);
      if (r) { r.flags = (r.flags || []).concat([S.uid]); ls.set('reviews', all); S.reviews = all; }
    },
  };

  /* ── chế độ Firebase ── */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('Không tải được ' + src));
      document.head.appendChild(s);
    });
  }
  let fb = null;
  const fire = {
    async init() {
      const base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
      await loadScript(base + 'firebase-app-compat.js');
      await Promise.all(['auth', 'firestore', 'storage'].map((m) => loadScript(base + 'firebase-' + m + '-compat.js')));
      const app = firebase.initializeApp(CFG);
      const auth = app.auth(), db = app.firestore(), st = app.storage();
      const cred = await auth.signInAnonymously();
      S.uid = cred.user.uid;
      fb = { db, st, FieldValue: firebase.firestore.FieldValue, Timestamp: firebase.firestore.Timestamp };
      const ms = (d) => { const ts = d.get('createdAt', { serverTimestamps: 'estimate' }); return ts ? ts.toMillis() : Date.now(); };
      db.collection('reviews').orderBy('createdAt', 'desc').limit(500).onSnapshot((snap) => {
        S.reviews = snap.docs.map((d) => {
          const x = d.data();
          return { id: d.id, placeId: x.placeId, rating: x.rating, tags: x.tags || [], comment: x.comment || '', crowd: x.crowd || null,
            photo: x.photoUrl || null, uid: x.uid, day: x.day, t: ms(d), flags: x.flags || [] };
        });
        changed();
      }, (err) => { S.error = err.message; changed(); });
      db.collection('crowdReports').where('createdAt', '>=', fb.Timestamp.fromMillis(Date.now() - 6 * 3600 * 1000)).onSnapshot((snap) => {
        S.crowd = snap.docs.map((d) => { const x = d.data(); return { id: d.id, placeId: x.placeId, level: x.level, uid: x.uid, t: ms(d) }; });
        changed();
      }, (err) => { S.error = err.message; changed(); });
    },
    async addReview(rec, photo, onProgress) {
      const id = S.uid + '_' + rec.placeId + '_' + rec.day;
      let photoUrl = null;
      if (photo) {
        const blob = await compressImage(photo, 1280, 0.7);
        if (blob.size > 2 * 1024 * 1024) throw new Error('Ảnh vẫn lớn hơn 2 MB sau khi nén — chọn ảnh khác.');
        const ref = fb.st.ref('reviews/' + rec.placeId + '/' + id + '.jpg');
        await new Promise((res, rej) => {
          const task = ref.put(blob, { contentType: 'image/jpeg' });
          task.on('state_changed', (s) => onProgress && onProgress(0.05 + 0.85 * (s.bytesTransferred / s.totalBytes)), rej, res);
        });
        photoUrl = await ref.getDownloadURL();
      }
      await fb.db.collection('reviews').doc(id).set({
        placeId: rec.placeId, rating: rec.rating, tags: rec.tags, comment: rec.comment, crowd: rec.crowd || null,
        photoUrl, uid: S.uid, day: rec.day, flags: [], createdAt: fb.FieldValue.serverTimestamp(),
      });
    },
    async reportCrowd(rec) {
      const slot = Math.floor(Date.now() / CROWD_GAP);
      await fb.db.collection('crowdReports').doc(S.uid + '_' + rec.placeId + '_' + slot).set({
        placeId: rec.placeId, level: rec.level, uid: S.uid, slot, createdAt: fb.FieldValue.serverTimestamp(),
      });
    },
    async flag(id) {
      await fb.db.collection('reviews').doc(id).update({ flags: fb.FieldValue.arrayUnion(S.uid) });
    },
  };

  const backend = () => (S.mode === 'firebase' ? fire : local);

  let initP = null;
  function init() {
    if (initP) return initP;
    initP = (async () => {
      if (S.mode === 'firebase') {
        try { await fire.init(); }
        catch (e) {
          // không kết nối được máy chủ → vẫn cho dùng ở chế độ local
          console.warn('Firebase lỗi, chuyển sang chế độ local:', e);
          S.error = 'Không kết nối được máy chủ đánh giá — tạm lưu trên máy này.';
          S.mode = 'local';
          local.init();
        }
      } else {
        local.init();
      }
      S.ready = true;
      changed();
    })();
    return initP;
  }

  /* ── thao tác ghi ── */
  async function addReview(data, onProgress) {
    await init();
    const c = canReview(data.placeId);
    if (!c.ok) throw new Error(c.reason);
    const rating = Math.round(Number(data.rating));
    if (!(rating >= 1 && rating <= 5)) throw new Error('Hãy chọn số sao (1–5).');
    const comment = String(data.comment || '').trim().slice(0, MAX_COMMENT);
    const rec = {
      id: rid(), placeId: data.placeId, rating, tags: (data.tags || []).filter((t) => TAGS.includes(t)).slice(0, 6),
      comment, crowd: [1, 2, 3].includes(data.crowd) ? data.crowd : null, photo: null,
      uid: S.uid, t: Date.now(), day: ymd(new Date()), flags: [],
    };
    await backend().addReview(rec, data.photo || null, onProgress);
    onProgress && onProgress(1);
    changed();
    return rec;
  }
  async function reportCrowd(placeId, level) {
    await init();
    const c = canCrowd(placeId);
    if (!c.ok) throw new Error('Bạn vừa báo nơi này rồi — báo lại sau ' + c.waitMin + ' phút nhé.');
    if (![1, 2, 3].includes(level)) throw new Error('Mức đông không hợp lệ.');
    const rec = { id: rid(), placeId, level, uid: S.uid, t: Date.now() };
    await backend().reportCrowd(rec);
    if (S.mode === 'firebase') S.crowd = S.crowd.concat([rec]);   // hiện ngay, snapshot sẽ ghi đè
    changed();
  }
  async function flag(id) {
    await init();
    const r = S.reviews.find((x) => x.id === id);
    if (!r || (r.flags || []).includes(S.uid)) { myFlags.add(id); ls.set('myflags', Array.from(myFlags)); changed(); return; }
    myFlags.add(id);
    try { ls.set('myflags', Array.from(myFlags)); } catch (e) { /* bỏ qua */ }
    await backend().flag(id);
    changed();
  }

  return {
    TAGS, MAX_COMMENT, HIDE_AT,
    get mode() { return S.mode; }, get ready() { return S.ready; }, get uid() { return S.uid; }, get error() { return S.error; },
    init, onChange: (f) => { subs.add(f); return () => subs.delete(f); },
    list, summary, crowdNow, canReview, canCrowd,
    addReview, reportCrowd, flag, compressImage,
  };
})();
