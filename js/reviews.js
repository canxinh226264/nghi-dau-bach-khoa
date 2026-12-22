/* Đánh giá kèm ảnh & tình trạng đông (chức năng ③ - Team B).
 *
 * Hai chế độ lưu trữ, cùng một API:
 *  - "firebase": khi js/firebase-config.js có cấu hình → Firestore + Storage + đăng nhập ẩn danh.
 *    + Tải tổng quan 1 lần lúc mở trang (.get()), chỉ bật onSnapshot khi mở hộp chi tiết và hủy ngay khi đóng
 *      (tránh tốn quota và rò rỉ listener - Task B8).
 *    + Khi mất mạng: tạm không tải SDK/ảnh Firebase, tự kết nối lại khi có mạng (Task A14).
 *  - "local" (mặc định khi chưa cấu hình): lưu trong localStorage của trình duyệt này — để chạy thử / demo.
 *
 * API Promise chuẩn (Task B2):
 *  - getReviews(placeId, limit)
 *  - addReview(data, fileOrProgress, onProgress)
 *  - reportCrowd(placeId, level)
 *  - getCrowdNow(placeId)
 *  - reportReview(id)
 *  - watchPlace(placeId) / unwatchPlace()
 */
window.Reviews = (function () {
  'use strict';

  const CFG = window.FIREBASE_CONFIG || null;
  const FB_VER = '10.14.1';
  const CROWD_WINDOW = 60 * 60 * 1000;   // mức đông "lúc này" = báo cáo trong 60 phút gần nhất
  const CROWD_GAP = 15 * 60 * 1000;      // mỗi máy báo lại sau 15 phút
  const HIDE_AT = 3;                     // ≥ 3 lượt báo cáo thì ẩn đánh giá
  const MAX_COMMENT = 300;
  const TARGET_IMG_BYTES = 300 * 1024;   // mục tiêu ảnh nén < 300 KB (Task B5)

  const TAGS = ['Yên tĩnh', 'Có ổ điện', 'Có chỗ ngồi', 'Rẻ', 'Mát', 'Đông', 'Wifi tốt', 'Sạch sẽ'];

  const S = {
    mode: CFG ? 'firebase' : 'local',
    ready: false,
    offline: navigator.onLine === false,
    uid: null,
    reviews: [],
    crowd: [],
    error: null,
  };
  const subs = new Set();
  const emit = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

  const ls = {
    get(k, d) { try { const v = localStorage.getItem('nghidau:rv:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { localStorage.setItem('nghidau:rv:' + k, JSON.stringify(v)); },
  };
  // Ngày YYYYMMDD theo giờ Việt Nam (UTC+7) — khớp hàm vnDay(request.time) trong firestore.rules
  function ymdVN(ms) {
    const d = new Date((ms || Date.now()) + 7 * 3600 * 1000);
    return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
  }
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const myFlags = new Set(ls.get('myflags', []));
  const seedFlags = ls.get('seedflags', {});   // lưu lượt báo cáo cho review khởi tạo trong chế độ local

  let seedCache = null;                        // dựng lại khi có lượt báo cáo mới (xem changed())
  function getSeeds() {
    if (seedCache) return seedCache;
    const raw = Array.isArray(window.HUST_SEED_REVIEWS) ? window.HUST_SEED_REVIEWS : [];
    seedCache = raw.map((r) => {
      const extra = seedFlags[r.id] || [];
      return Object.assign({}, r, { flags: (r.flags || []).concat(extra) });
    });
    return seedCache;
  }

  /* ── chuyển lỗi mạng / Firebase sang thông báo tiếng Việt dễ hiểu (Task B2, B3) ── */
  function friendlyError(err, fallback) {
    if (navigator.onLine === false) return new Error('Đang ngoại tuyến — cần kết nối mạng để thực hiện thao tác này.');
    const code = (err && err.code) || '';
    const msg = (err && err.message) || '';
    if (code === 'permission-denied' || /permission/i.test(msg)) {
      return new Error('Bạn đã đạt giới hạn gửi cho địa điểm này (hoặc quyền gửi bị từ chối). Vui lòng thử lại sau.');
    }
    if (code === 'already-exists') {
      return new Error('Bạn đã gửi cho địa điểm này trong khung thời gian hiện tại rồi.');
    }
    if (code === 'unavailable' || code === 'deadline-exceeded' || /offline|network|failed to fetch/i.test(msg)) {
      return new Error('Mạng yếu hoặc mất kết nối — không gửi được lúc này, hãy thử lại sau nhé.');
    }
    if (code === 'storage/unauthorized') {
      return new Error('Ảnh không hợp lệ hoặc vượt quá 2 MB — hãy chọn ảnh nhỏ hơn.');
    }
    return err instanceof Error ? err : new Error(fallback || 'Đã có lỗi xảy ra, vui lòng thử lại.');
  }

  /* ── nén ảnh ở trình duyệt: cạnh dài ≤ 1280 px, JPEG ≤ 0,7, tự giảm để < 300 KB (Task B5) ── */
  async function compressImage(file, maxSide, quality, maxBytes) {
    maxSide = maxSide || 1280;
    quality = quality || 0.7;
    maxBytes = maxBytes || TARGET_IMG_BYTES;
    let src, objUrl = null;
    if (window.createImageBitmap) {
      try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { src = null; }
    }
    if (!src) {
      objUrl = URL.createObjectURL(file);
      src = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('Không đọc được ảnh này.'));
        img.src = objUrl;
      });
    }
    const w0 = src.width, h0 = src.height;
    const renderBlob = (side, q) => {
      const k = Math.min(1, side / Math.max(w0, h0));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * k));
      c.height = Math.max(1, Math.round(h0 * k));
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Không nén được ảnh.'))), 'image/jpeg', q));
    };
    try {
      const attempts = [
        [maxSide, quality],
        [maxSide, Math.max(0.55, quality - 0.14)],
        [Math.min(maxSide, 1024), 0.52],
        [Math.min(maxSide, 840), 0.45],
      ];
      let blob = null;
      for (const [side, q] of attempts) {
        blob = await renderBlob(side, q);
        if (blob.size <= maxBytes) break;
      }
      return blob;
    } finally {
      if (src && src.close) src.close();
      if (objUrl) URL.revokeObjectURL(objUrl);
    }
  }
  const blobToDataURL = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

  /* ── tra cứu (gộp dữ liệu thật/local với đánh giá khởi tạo của Nhóm khảo sát) ── */
  const visible = (r) => !myFlags.has(r.id) && (r.flags || []).length < HIDE_AT;

  function mergedReviews(placeId) {
    const seen = new Set();
    const out = [];
    for (const r of S.reviews) {
      if (placeId && r.placeId !== placeId) continue;
      if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
    }
    for (const r of getSeeds()) {
      if (placeId && r.placeId !== placeId) continue;
      if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
    }
    return out;
  }

  function list(placeId, limit) {
    const rs = mergedReviews(placeId).filter(visible).sort((a, b) => b.t - a.t);
    return limit > 0 ? rs.slice(0, limit) : rs;
  }

  const sumCache = new Map();
  function summary(placeId) {
    if (!sumCache.has(placeId)) {
      const rs = list(placeId);
      sumCache.set(placeId, rs.length ? { avg: rs.reduce((s, r) => s + r.rating, 0) / rs.length, count: rs.length } : { avg: 0, count: 0 });
    }
    return sumCache.get(placeId);
  }

  /** mức đông lúc này: gộp báo cáo trong 60 phút gần nhất, chọn mức xuất hiện nhiều nhất (hòa lấy mới nhất) */
  function crowdNow(placeId, now) {
    now = now || Date.now();
    const rs = S.crowd.filter((c) => c.placeId === placeId && now - c.t < CROWD_WINDOW)
      .concat(S.reviews.filter((r) => r.placeId === placeId && r.crowd && now - r.t < CROWD_WINDOW && visible(r)).map((r) => ({ level: r.crowd, t: r.t })));
    if (!rs.length) return null;
    rs.sort((a, b) => b.t - a.t);
    const cnt = { 1: 0, 2: 0, 3: 0 };
    rs.forEach((c) => { if (cnt[c.level] != null) cnt[c.level]++; });
    let level = rs[0].level;
    for (const l of [1, 2, 3]) if (cnt[l] > cnt[level]) level = l;
    return { level, n: rs.length, minsAgo: Math.max(0, Math.round((now - rs[0].t) / 60000)) };
  }

  function canReview(placeId) {
    const today = ymdVN();
    const done = S.reviews.some((r) => r.placeId === placeId && r.uid === S.uid && r.day === today);
    return done ? { ok: false, reason: 'Hôm nay bạn đã đánh giá nơi này rồi — mai quay lại nhé.' } : { ok: true };
  }
  function canCrowd(placeId) {
    const mine = S.crowd.filter((c) => c.placeId === placeId && c.uid === S.uid).sort((a, b) => b.t - a.t)[0];
    if (!mine) return { ok: true };
    const wait = CROWD_GAP - (Date.now() - mine.t);
    return wait > 0 ? { ok: false, waitMin: Math.ceil(wait / 60000), level: mine.level } : { ok: true };
  }
  function changed() { sumCache.clear(); seedCache = null; emit(); }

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
        const small = await compressImage(photo, 900, 0.62, 180 * 1024);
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
      if (r) {
        r.flags = (r.flags || []).concat([S.uid]);
        ls.set('reviews', all);
        S.reviews = all;
      } else {
        seedFlags[id] = (seedFlags[id] || []).concat([S.uid]);
        try { ls.set('seedflags', seedFlags); } catch (e) { /* bỏ qua */ }
      }
    },
    watchPlace() {},
    unwatchPlace() {},
  };

  /* ── chế độ Firebase (Task B1, B2, B3, B8) ── */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('Không tải được ' + src));
      document.head.appendChild(s);
    });
  }
  let fb = null;
  let watchUnsubs = [];
  let watchedPlaceId = null;

  function docToReview(d) {
    const x = d.data();
    const ts = d.get('createdAt', { serverTimestamps: 'estimate' });
    return {
      id: d.id, placeId: x.placeId, rating: x.rating, tags: x.tags || [], comment: x.comment || '',
      crowd: x.crowd || null, photo: x.photoUrl || null, author: x.author || null,
      uid: x.uid, day: x.day, t: ts ? ts.toMillis() : Date.now(), flags: x.flags || [],
    };
  }
  function docToCrowd(d) {
    const x = d.data();
    const ts = d.get('createdAt', { serverTimestamps: 'estimate' });
    return { id: d.id, placeId: x.placeId, level: x.level, uid: x.uid, t: ts ? ts.toMillis() : Date.now() };
  }

  const fire = {
    async init() {
      const base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
      await loadScript(base + 'firebase-app-compat.js');
      await Promise.all(['auth', 'firestore', 'storage'].map((m) => loadScript(base + 'firebase-' + m + '-compat.js')));
      const app = firebase.apps && firebase.apps.length ? firebase.apps[0] : firebase.initializeApp(CFG);
      const auth = app.auth(), db = app.firestore(), st = app.storage();
      const cred = await auth.signInAnonymously();
      S.uid = cred.user.uid;
      fb = { db, st, FieldValue: firebase.firestore.FieldValue, Timestamp: firebase.firestore.Timestamp };

      // Tải 1 lần lúc khởi động để hiện badge trên danh sách — KHÔNG giữ onSnapshot toàn cục để tiết kiệm quota (Task B8)
      const [revSnap, crSnap] = await Promise.all([
        db.collection('reviews').orderBy('createdAt', 'desc').limit(300).get(),
        db.collection('crowdReports').where('createdAt', '>=', fb.Timestamp.fromMillis(Date.now() - CROWD_WINDOW)).get(),
      ]);
      S.reviews = revSnap.docs.map(docToReview);
      S.crowd = crSnap.docs.map(docToCrowd);
      if (watchedPlaceId) this.watchPlace(watchedPlaceId);
    },
    watchPlace(placeId) {
      this.unwatchPlace();
      watchedPlaceId = placeId;
      if (!fb || !placeId || S.offline) return;
      // Chỉ bật onSnapshot cho đúng địa điểm đang mở chi tiết, hủy ngay khi đóng (Task B8)
      const u1 = fb.db.collection('reviews').where('placeId', '==', placeId).limit(50).onSnapshot((snap) => {
        const fresh = snap.docs.map(docToReview);
        S.reviews = S.reviews.filter((r) => r.placeId !== placeId).concat(fresh);
        changed();
      }, () => { /* giữ dữ liệu hiện có nếu mất mạng tạm thời */ });
      const u2 = fb.db.collection('crowdReports')
        .where('placeId', '==', placeId)
        .where('createdAt', '>=', fb.Timestamp.fromMillis(Date.now() - CROWD_WINDOW))
        .onSnapshot((snap) => {
          const fresh = snap.docs.map(docToCrowd);
          S.crowd = S.crowd.filter((c) => c.placeId !== placeId).concat(fresh);
          changed();
        }, () => {});
      watchUnsubs = [u1, u2];
    },
    unwatchPlace() {
      watchedPlaceId = null;
      watchUnsubs.forEach((u) => { try { u(); } catch (e) {} });
      watchUnsubs = [];
    },
    async addReview(rec, photo, onProgress) {
      const id = S.uid + '_' + rec.placeId + '_' + rec.day;
      let photoUrl = null;
      if (photo) {
        const blob = await compressImage(photo, 1280, 0.7, TARGET_IMG_BYTES);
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
        photoUrl, author: null, uid: S.uid, day: rec.day, flags: [], createdAt: fb.FieldValue.serverTimestamp(),
      });
      rec.id = id;
      rec.photo = photoUrl;
      S.reviews = S.reviews.filter((r) => r.id !== id).concat([rec]);
    },
    async reportCrowd(rec) {
      const slot = Math.floor(Date.now() / CROWD_GAP);
      await fb.db.collection('crowdReports').doc(S.uid + '_' + rec.placeId + '_' + slot).set({
        placeId: rec.placeId, level: rec.level, uid: S.uid, slot, createdAt: fb.FieldValue.serverTimestamp(),
      });
    },
    async flag(id) {
      if (String(id).startsWith('seed-')) return;
      await fb.db.collection('reviews').doc(id).update({ flags: fb.FieldValue.arrayUnion(S.uid) });
    },
  };

  const backend = () => (S.mode === 'firebase' ? fire : local);

  let initP = null;
  function init() {
    if (initP) return initP;
    initP = (async () => {
      S.offline = navigator.onLine === false;
      if (S.mode === 'firebase') {
        if (S.offline) {
          // Ngoại tuyến: không tải SDK/ảnh Firebase (Task A14), chờ có mạng sẽ kết nối
          S.error = 'Đang ngoại tuyến — đánh giá trực tuyến sẽ tải khi có mạng.';
          local.init();
        } else {
          try { await fire.init(); S.error = null; }
          catch (e) {
            console.warn('Firebase lỗi, chuyển sang chế độ local:', e);
            S.error = 'Không kết nối được máy chủ đánh giá — tạm lưu trên máy này.';
            S.mode = 'local';
            local.init();
          }
        }
      } else {
        local.init();
      }
      S.ready = true;
      changed();
    })();
    return initP;
  }

  addEventListener('online', () => {
    S.offline = false;
    if (CFG && !fb) {
      S.mode = 'firebase';
      initP = null;
      init();
    } else if (watchedPlaceId) {
      backend().watchPlace(watchedPlaceId);
    }
    changed();
  });
  addEventListener('offline', () => {
    S.offline = true;
    fire.unwatchPlace();
    changed();
  });

  /* ── API Promise chuẩn (Task B2) ── */
  async function getReviews(placeId, limit) {
    try {
      await init();
      return list(placeId, limit);
    } catch (e) { throw friendlyError(e, 'Không tải được danh sách đánh giá.'); }
  }

  async function getCrowdNow(placeId) {
    try {
      await init();
      return crowdNow(placeId);
    } catch (e) { throw friendlyError(e, 'Không tải được tình trạng đông.'); }
  }

  /** Hỗ trợ cả addReview({ placeId, rating, ..., photo }, onProgress) lẫn addReview(data, file, onProgress) */
  async function addReview(data, fileOrProgress, maybeProgress) {
    try {
      await init();
      if (CFG && S.offline) throw new Error('Đang ngoại tuyến — hãy kết nối mạng để gửi đánh giá.');
      let photo = data.photo || null;
      let onProgress = typeof fileOrProgress === 'function' ? fileOrProgress : maybeProgress;
      if (fileOrProgress && typeof fileOrProgress !== 'function') photo = fileOrProgress;

      const c = canReview(data.placeId);
      if (!c.ok) throw new Error(c.reason);
      const rating = Math.round(Number(data.rating));
      if (!(rating >= 1 && rating <= 5)) throw new Error('Hãy chọn số sao (1–5).');
      const comment = String(data.comment || '').trim().slice(0, MAX_COMMENT);
      const rec = {
        id: rid(), placeId: data.placeId, rating, tags: (data.tags || []).filter((t) => TAGS.includes(t)).slice(0, 6),
        comment, crowd: [1, 2, 3].includes(data.crowd) ? data.crowd : null, photo: null, author: null,
        uid: S.uid, t: Date.now(), day: ymdVN(), flags: [],
      };
      await backend().addReview(rec, photo, onProgress);
      onProgress && onProgress(1);
      changed();
      return rec;
    } catch (e) { throw friendlyError(e, 'Không đăng được đánh giá, vui lòng thử lại.'); }
  }

  async function reportCrowd(placeId, level) {
    try {
      await init();
      if (CFG && S.offline) throw new Error('Đang ngoại tuyến — cần có mạng để gửi báo cáo mức đông.');
      const c = canCrowd(placeId);
      if (!c.ok) throw new Error('Bạn vừa báo nơi này rồi — báo lại sau ' + c.waitMin + ' phút nhé.');
      if (![1, 2, 3].includes(level)) throw new Error('Mức đông không hợp lệ.');
      const rec = { id: rid(), placeId, level, uid: S.uid, t: Date.now() };
      await backend().reportCrowd(rec);
      if (S.mode === 'firebase') S.crowd = S.crowd.concat([rec]);
      changed();
      return rec;
    } catch (e) { throw friendlyError(e, 'Không gửi được báo cáo mức đông.'); }
  }

  async function flag(id) {
    try {
      await init();
      const r = mergedReviews().find((x) => x.id === id);
      if (!r || (r.flags || []).includes(S.uid)) {
        myFlags.add(id);
        try { ls.set('myflags', Array.from(myFlags)); } catch (e) {}
        changed();
        return;
      }
      myFlags.add(id);
      try { ls.set('myflags', Array.from(myFlags)); } catch (e) {}
      await backend().flag(id);
      changed();
    } catch (e) { throw friendlyError(e, 'Không gửi được báo cáo đánh giá.'); }
  }

  function watchPlace(placeId) {
    watchedPlaceId = placeId;
    if (S.mode === 'firebase' && fb) fire.watchPlace(placeId);
  }
  function unwatchPlace() {
    fire.unwatchPlace();
  }

  return {
    TAGS, MAX_COMMENT, HIDE_AT, TARGET_IMG_BYTES,
    get mode() { return S.mode; }, get ready() { return S.ready; }, get offline() { return S.offline; },
    get uid() { return S.uid; }, get error() { return S.error; },
    init, onChange: (f) => { subs.add(f); return () => subs.delete(f); },
    list, summary, crowdNow, canReview, canCrowd,
    getReviews, getCrowdNow, addReview, reportCrowd, flag, reportReview: flag,
    watchPlace, unwatchPlace, compressImage,
  };
})();
