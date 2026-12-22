/* Đánh giá kèm ảnh, tình trạng đông & đánh giá từ Google Places API.
 *
 * Ba chế độ lưu trữ, cùng một API thống nhất:
 *  1. "api" (ưu tiên khi chạy qua server.js): lưu toàn bộ vào SQLite database riêng (data/nghidau.db)
 *     + proxy Google Places API (New) để lấy đánh giá có sẵn trên Google Maps.
 *  2. "firebase": khi không chạy server.js nhưng có js/firebase-config.js.
 *  3. "local": fallback localStorage khi mở web tĩnh không có máy chủ.
 */
window.Reviews = (function () {
  'use strict';

  const API = (window.API_BASE || '').replace(/\/$/, '');
  const CFG = window.FIREBASE_CONFIG || null;
  const FB_VER = '10.14.1';
  const CROWD_WINDOW = 60 * 60 * 1000;
  const CROWD_GAP = 15 * 60 * 1000;
  const HIDE_AT = 3;
  const MAX_COMMENT = 300;
  const TARGET_IMG_BYTES = 300 * 1024;

  const TAGS = ['Yên tĩnh', 'Có ổ điện', 'Có chỗ ngồi', 'Rẻ', 'Mát', 'Đông', 'Wifi tốt', 'Sạch sẽ'];

  const S = {
    mode: 'local',
    ready: false,
    offline: navigator.onLine === false,
    uid: null,
    reviews: [],
    crowd: [],
    error: null,
    // cache cho chế độ API (SQLite backend)
    apiSummaries: {},
    apiCrowd: {},
    apiPlaceReviews: new Map(),
    apiReviewedToday: new Set(),
    apiCrowdWait: {},
    googleCache: new Map(),
  };
  const subs = new Set();
  const emit = () => subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

  const ls = {
    get(k, d) { try { const v = localStorage.getItem('nghidau:rv:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { localStorage.setItem('nghidau:rv:' + k, JSON.stringify(v)); },
  };
  function ymdVN(ms) {
    const d = new Date((ms || Date.now()) + 7 * 3600 * 1000);
    return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
  }
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const myFlags = new Set(ls.get('myflags', []));
  const seedFlags = ls.get('seedflags', {});

  let seedCache = null;                        // dựng lại khi có lượt báo cáo mới (xem changed())
  function getSeeds() {
    if (seedCache) return seedCache;
    const raw = Array.isArray(window.HUST_SEED_REVIEWS) ? window.HUST_SEED_REVIEWS : [];
    seedCache = raw.map((r) => Object.assign({}, r, { flags: (r.flags || []).concat(seedFlags[r.id] || []) }));
    return seedCache;
  }

  function friendlyError(err, fallback) {
    if (navigator.onLine === false) return new Error('Đang ngoại tuyến — cần kết nối mạng để thực hiện thao tác này.');
    const code = (err && err.code) || '';
    const msg = (err && err.message) || '';
    if (code === 'permission-denied' || /permission/i.test(msg)) {
      return new Error('Bạn đã đạt giới hạn gửi cho địa điểm này (hoặc không có quyền). Vui lòng thử lại sau.');
    }
    if (code === 'already-exists') {
      return new Error('Bạn đã gửi cho địa điểm này trong khung thời gian hiện tại rồi.');
    }
    if (code === 'unavailable' || code === 'deadline-exceeded' || /offline|network|failed to fetch/i.test(msg)) {
      return new Error('Mạng yếu hoặc mất kết nối — không gửi được lúc này, hãy thử lại sau nhé.');
    }
    return err instanceof Error ? err : new Error(fallback || 'Đã có lỗi xảy ra, vui lòng thử lại.');
  }

  /* ── nén ảnh ở trình duyệt: ≤ 1280 px, JPEG ≤ 0,7, tự giảm để < 300 KB ── */
  async function compressImage(file, maxSide, quality, maxBytes) {
    maxSide = maxSide || 1280;
    quality = quality || 0.7;
    maxBytes = maxBytes || TARGET_IMG_BYTES;
    let src, objUrl = null;
    if (window.createImageBitmap) {
      try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { src = null; }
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

  /* ── chế độ API (Node.js + SQLite database riêng) ── */
  async function apiReq(url, opts) {
    const res = await fetch(API + url, Object.assign({
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
    }, opts || {}));
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Lỗi máy chủ (${res.status}).`);
    return json;
  }

  let pollTimer = 0;
  const apiBackend = {
    async loadSummary() {
      const j = await apiReq('/api/reviews/summary');
      S.apiSummaries = j.summaries || {};
      S.apiCrowd = j.crowd || {};
      S.apiReviewedToday = new Set(j.reviewedToday || []);
      S.apiCrowdWait = j.crowdWait || {};
      changed();
    },
    async loadPlace(placeId) {
      if (!placeId) return;
      const j = await apiReq('/api/reviews?placeId=' + encodeURIComponent(placeId));
      S.apiPlaceReviews.set(placeId, j.reviews || []);
      if (j.summary && j.summary.count) S.apiSummaries[placeId] = j.summary;
      else delete S.apiSummaries[placeId];
      if (j.crowdNow) S.apiCrowd[placeId] = j.crowdNow;
      else delete S.apiCrowd[placeId];
      if (j.canReview && !j.canReview.ok && !j.canReview.needLogin) S.apiReviewedToday.add(placeId);
      else S.apiReviewedToday.delete(placeId);
      if (j.canCrowd && !j.canCrowd.ok) S.apiCrowdWait[placeId] = { waitMin: j.canCrowd.waitMin, level: j.canCrowd.level };
      else delete S.apiCrowdWait[placeId];
      changed();
    },
    async addReview(rec, photo, onProgress) {
      let photoDataUrl = null;
      if (photo) {
        onProgress && onProgress(0.25);
        const blob = await compressImage(photo, 1280, 0.7, TARGET_IMG_BYTES);
        photoDataUrl = await blobToDataURL(blob);
        onProgress && onProgress(0.6);
      }
      const j = await apiReq('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          placeId: rec.placeId,
          rating: rec.rating,
          tags: rec.tags,
          comment: rec.comment,
          crowd: rec.crowd,
          photoDataUrl,
        }),
      });
      onProgress && onProgress(0.95);
      S.apiReviewedToday.add(rec.placeId);
      await this.loadPlace(rec.placeId);
      return j.review;
    },
    async deleteReview(id, placeId) {
      await apiReq('/api/reviews/' + encodeURIComponent(id), { method: 'DELETE' });
      if (placeId) await this.loadPlace(placeId);
      else await this.loadSummary();
    },
    async reportCrowd(rec) {
      const j = await apiReq('/api/crowd', {
        method: 'POST',
        body: JSON.stringify({ placeId: rec.placeId, level: rec.level }),
      });
      if (j.crowdNow) S.apiCrowd[rec.placeId] = j.crowdNow;
      if (j.canCrowd && !j.canCrowd.ok) S.apiCrowdWait[rec.placeId] = { waitMin: j.canCrowd.waitMin, level: j.canCrowd.level };
      changed();
    },
    async flag(id, placeId) {
      await apiReq('/api/reviews/' + encodeURIComponent(id) + '/flag', { method: 'POST' });
      if (placeId) await this.loadPlace(placeId);
      else await this.loadSummary();
    },
    watchPlace(placeId) {
      this.unwatchPlace();
      if (!placeId || S.offline) return;
      this.loadPlace(placeId).catch(() => {});
      // Làm mới nhẹ mỗi 30 giây khi đang mở hộp chi tiết
      pollTimer = setInterval(() => {
        if (!document.hidden && !S.offline) this.loadPlace(placeId).catch(() => {});
      }, 30000);
    },
    unwatchPlace() {
      clearInterval(pollTimer);
      pollTimer = 0;
    },
  };

  /* ── chế độ local (khi không chạy server.js) ── */
  const visible = (r) => !myFlags.has(r.id) && (r.flags || []).length < HIDE_AT;
  function mergedLocalReviews(placeId) {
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

  const local = {
    init() {
      S.uid = ls.get('uid', null);
      if (!S.uid) { S.uid = 'local-' + rid(); try { ls.set('uid', S.uid); } catch {} }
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
      catch { throw new Error('Bộ nhớ trình duyệt đã đầy — thử đăng lại mà không kèm ảnh.'); }
      S.reviews = all;
      return rec;
    },
    async deleteReview(id) {
      const all = ls.get('reviews', []).filter((r) => r.id !== id);
      ls.set('reviews', all);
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
        try { ls.set('seedflags', seedFlags); } catch {}
      }
    },
    watchPlace() {},
    unwatchPlace() {},
  };

  /* ── chế độ Firebase (nếu cấu hình FIREBASE_CONFIG và không chạy server.js) ── */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('Không tải được ' + src));
      document.head.appendChild(s);
    });
  }
  let fb = null, watchUnsubs = [], watchedPlaceId = null;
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
      const u1 = fb.db.collection('reviews').where('placeId', '==', placeId).limit(50).onSnapshot((snap) => {
        S.reviews = S.reviews.filter((r) => r.placeId !== placeId).concat(snap.docs.map(docToReview));
        changed();
      }, () => {});
      const u2 = fb.db.collection('crowdReports').where('placeId', '==', placeId)
        .where('createdAt', '>=', fb.Timestamp.fromMillis(Date.now() - CROWD_WINDOW)).onSnapshot((snap) => {
          S.crowd = S.crowd.filter((c) => c.placeId !== placeId).concat(snap.docs.map(docToCrowd));
          changed();
        }, () => {});
      watchUnsubs = [u1, u2];
    },
    unwatchPlace() {
      watchedPlaceId = null;
      watchUnsubs.forEach((u) => { try { u(); } catch {} });
      watchUnsubs = [];
    },
    async addReview(rec, photo, onProgress) {
      const id = S.uid + '_' + rec.placeId + '_' + rec.day;
      let photoUrl = null;
      if (photo) {
        const blob = await compressImage(photo, 1280, 0.7, TARGET_IMG_BYTES);
        const ref = fb.st.ref('reviews/' + rec.placeId + '/' + id + '.jpg');
        await new Promise((res, rej) => {
          const task = ref.put(blob, { contentType: 'image/jpeg' });
          task.on('state_changed', (s) => onProgress && onProgress(0.05 + 0.85 * (s.bytesTransferred / s.totalBytes)), rej, res);
        });
        photoUrl = await ref.getDownloadURL();
      }
      await fb.db.collection('reviews').doc(id).set({
        placeId: rec.placeId, rating: rec.rating, tags: rec.tags, comment: rec.comment, crowd: rec.crowd || null,
        photoUrl, author: rec.author || null, uid: S.uid, day: rec.day, flags: [], createdAt: fb.FieldValue.serverTimestamp(),
      });
      rec.id = id; rec.photo = photoUrl;
      S.reviews = S.reviews.filter((r) => r.id !== id).concat([rec]);
      return rec;
    },
    async deleteReview() { throw new Error('Không hỗ trợ xóa ở chế độ Firebase.'); },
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

  /* ── Tra cứu thống nhất ── */
  const sumCache = new Map();
  function changed() { sumCache.clear(); seedCache = null; emit(); }

  function list(placeId, limit) {
    if (S.mode === 'api') {
      const arr = S.apiPlaceReviews.get(placeId);
      if (arr) return limit > 0 ? arr.slice(0, limit) : arr;
      // Trong khi chưa tải xong chi tiết, hiển thị tạm seed reviews cho mượt
      const fallback = getSeeds().filter((r) => r.placeId === placeId);
      return limit > 0 ? fallback.slice(0, limit) : fallback;
    }
    const rs = mergedLocalReviews(placeId).filter(visible).sort((a, b) => b.t - a.t);
    return limit > 0 ? rs.slice(0, limit) : rs;
  }

  function summary(placeId) {
    if (S.mode === 'api') return S.apiSummaries[placeId] || { avg: 0, count: 0 };
    if (!sumCache.has(placeId)) {
      const rs = list(placeId);
      sumCache.set(placeId, rs.length ? { avg: rs.reduce((s, r) => s + r.rating, 0) / rs.length, count: rs.length } : { avg: 0, count: 0 });
    }
    return sumCache.get(placeId);
  }

  function crowdNow(placeId, now) {
    if (S.mode === 'api') return S.apiCrowd[placeId] || null;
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

  function currentUser() { return window.Auth ? window.Auth.user : null; }

  function canReview(placeId) {
    const u = currentUser();
    if (S.mode === 'api') {
      if (!u) return { ok: false, needLogin: true, reason: 'Hãy đăng nhập để viết đánh giá và lưu vào cơ sở dữ liệu.' };
      if (S.apiReviewedToday.has(placeId)) return { ok: false, reason: 'Hôm nay bạn đã đánh giá nơi này rồi — mai quay lại nhé.' };
      return { ok: true };
    }
    const uid = u ? u.id : S.uid;
    const today = ymdVN();
    const done = S.reviews.some((r) => r.placeId === placeId && r.uid === uid && r.day === today);
    return done ? { ok: false, reason: 'Hôm nay bạn đã đánh giá nơi này rồi — mai quay lại nhé.' } : { ok: true };
  }

  function canCrowd(placeId) {
    if (S.mode === 'api') {
      const w = S.apiCrowdWait[placeId];
      return w ? { ok: false, waitMin: w.waitMin, level: w.level } : { ok: true };
    }
    const mine = S.crowd.filter((c) => c.placeId === placeId && c.uid === S.uid).sort((a, b) => b.t - a.t)[0];
    if (!mine) return { ok: true };
    const wait = CROWD_GAP - (Date.now() - mine.t);
    return wait > 0 ? { ok: false, waitMin: Math.ceil(wait / 60000), level: mine.level } : { ok: true };
  }

  /* ── Khởi động ── */
  let initP = null;
  function init() {
    if (initP) return initP;
    initP = (async () => {
      S.offline = navigator.onLine === false;
      const authState = window.Auth ? await window.Auth.init() : { mode: 'local', user: null };
      if (authState.mode === 'api' && !S.offline) {
        S.mode = 'api';
        S.uid = authState.user ? authState.user.id : null;
        S.error = null;
        try { await apiBackend.loadSummary(); }
        catch (e) { S.error = 'Không tải được dữ liệu từ máy chủ.'; }
      } else if (CFG) {
        S.mode = 'firebase';
        if (S.offline) {
          S.error = 'Đang ngoại tuyến — đánh giá trực tuyến sẽ tải khi có mạng.';
          local.init();
        } else {
          try { await fire.init(); S.error = null; }
          catch {
            S.error = 'Không kết nối được máy chủ đánh giá — tạm lưu trên máy này.';
            S.mode = 'local';
            local.init();
          }
        }
      } else {
        S.mode = 'local';
        local.init();
      }
      S.ready = true;
      changed();
    })();
    return initP;
  }

  if (window.Auth) {
    window.Auth.onChange((u) => {
      if (S.mode === 'api') {
        S.uid = u ? u.id : null;
        apiBackend.loadSummary().catch(() => {});
        if (watchedPlaceId) apiBackend.loadPlace(watchedPlaceId).catch(() => {});
      } else {
        changed();
      }
    });
  }

  addEventListener('online', () => {
    S.offline = false;
    if (S.mode === 'api') {
      apiBackend.loadSummary().catch(() => {});
      if (watchedPlaceId) apiBackend.watchPlace(watchedPlaceId);
    } else if (CFG && !fb) {
      S.mode = 'firebase'; initP = null; init();
    }
    changed();
  });
  addEventListener('offline', () => {
    S.offline = true;
    apiBackend.unwatchPlace();
    fire.unwatchPlace();
    changed();
  });

  /* ── Google Places API (lấy đánh giá & thông tin có sẵn trên Google Maps) ── */
  async function getGooglePlace(place, forceRefresh) {
    if (!place || !place.id) return null;
    const key = place.id;
    if (!forceRefresh && S.googleCache.has(key)) return S.googleCache.get(key);
    const searchUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place.name + ' Đại học Bách khoa Hà Nội');
    if (S.offline) {
      return { configured: false, offline: true, googleMapsSearchUrl: searchUrl, message: 'Đang ngoại tuyến — đánh giá Google Maps sẽ tải khi có mạng.' };
    }
    await init();
    if (S.mode !== 'api') {
      const out = { configured: false, googleMapsSearchUrl: searchUrl, message: 'Chạy máy chủ bằng `node server.js` kèm GOOGLE_MAPS_API_KEY trong `.env` để tải đánh giá trực tiếp từ Google Maps.' };
      S.googleCache.set(key, out);
      return out;
    }
    try {
      const qs = new URLSearchParams({
        name: place.name,
        lat: String(place.lat),
        lng: String(place.lng),
      });
      if (forceRefresh) qs.set('refresh', '1');
      const res = await apiReq('/api/google-place/' + encodeURIComponent(place.id) + '?' + qs.toString());
      S.googleCache.set(key, res);
      return res;
    } catch (e) {
      return { configured: true, error: e.message, googleMapsSearchUrl: searchUrl };
    }
  }

  /* ── API Promise chuẩn ── */
  async function getReviews(placeId, limit) {
    try {
      await init();
      if (S.mode === 'api') await apiBackend.loadPlace(placeId);
      return list(placeId, limit);
    } catch (e) { throw friendlyError(e, 'Không tải được danh sách đánh giá.'); }
  }

  async function getCrowdNow(placeId) {
    try {
      await init();
      if (S.mode === 'api') {
        const j = await apiReq('/api/crowd?placeId=' + encodeURIComponent(placeId));
        if (j.crowdNow) S.apiCrowd[placeId] = j.crowdNow;
      }
      return crowdNow(placeId);
    } catch (e) { throw friendlyError(e, 'Không tải được tình trạng đông.'); }
  }

  async function addReview(data, fileOrProgress, maybeProgress) {
    try {
      await init();
      if ((S.mode === 'api' || CFG) && S.offline) throw new Error('Đang ngoại tuyến — hãy kết nối mạng để gửi đánh giá.');
      let photo = data.photo || null;
      let onProgress = typeof fileOrProgress === 'function' ? fileOrProgress : maybeProgress;
      if (fileOrProgress && typeof fileOrProgress !== 'function') photo = fileOrProgress;

      const c = canReview(data.placeId);
      if (!c.ok) throw new Error(c.reason);
      const rating = Math.round(Number(data.rating));
      if (!(rating >= 1 && rating <= 5)) throw new Error('Hãy chọn số sao (1–5).');
      const comment = String(data.comment || '').trim().slice(0, MAX_COMMENT);
      const u = currentUser();
      const rec = {
        id: rid(), placeId: data.placeId, rating, tags: (data.tags || []).filter((t) => TAGS.includes(t)).slice(0, 6),
        comment, crowd: [1, 2, 3].includes(data.crowd) ? data.crowd : null, photo: null,
        author: u ? u.displayName : null,
        uid: u ? u.id : S.uid, t: Date.now(), day: ymdVN(), flags: [],
      };
      const out = S.mode === 'api'
        ? await apiBackend.addReview(rec, photo, onProgress)
        : S.mode === 'firebase'
          ? await fire.addReview(rec, photo, onProgress)
          : await local.addReview(rec, photo, onProgress);
      onProgress && onProgress(1);
      changed();
      return out || rec;
    } catch (e) { throw friendlyError(e, 'Không đăng được đánh giá, vui lòng thử lại.'); }
  }

  async function deleteReview(id, placeId) {
    try {
      await init();
      if (S.mode === 'api') await apiBackend.deleteReview(id, placeId);
      else if (S.mode === 'local') await local.deleteReview(id);
      else await fire.deleteReview(id);
      changed();
    } catch (e) { throw friendlyError(e, 'Không xóa được đánh giá.'); }
  }

  async function reportCrowd(placeId, level) {
    try {
      await init();
      if ((S.mode === 'api' || CFG) && S.offline) throw new Error('Đang ngoại tuyến — cần có mạng để gửi báo cáo mức đông.');
      const c = canCrowd(placeId);
      if (!c.ok) throw new Error('Bạn vừa báo nơi này rồi — báo lại sau ' + c.waitMin + ' phút nhé.');
      if (![1, 2, 3].includes(level)) throw new Error('Mức đông không hợp lệ.');
      const rec = { id: rid(), placeId, level, uid: S.uid, t: Date.now() };
      if (S.mode === 'api') await apiBackend.reportCrowd(rec);
      else if (S.mode === 'firebase') { await fire.reportCrowd(rec); S.crowd = S.crowd.concat([rec]); }
      else await local.reportCrowd(rec);
      changed();
      return rec;
    } catch (e) { throw friendlyError(e, 'Không gửi được báo cáo mức đông.'); }
  }

  async function flag(id, placeId) {
    try {
      await init();
      if (S.mode === 'api') {
        await apiBackend.flag(id, placeId);
        return;
      }
      const r = mergedLocalReviews().find((x) => x.id === id);
      if (!r || (r.flags || []).includes(S.uid)) {
        myFlags.add(id);
        try { ls.set('myflags', Array.from(myFlags)); } catch {}
        changed();
        return;
      }
      myFlags.add(id);
      try { ls.set('myflags', Array.from(myFlags)); } catch {}
      if (S.mode === 'firebase') await fire.flag(id);
      else await local.flag(id);
      changed();
    } catch (e) { throw friendlyError(e, 'Không gửi được báo cáo đánh giá.'); }
  }

  function watchPlace(placeId) {
    watchedPlaceId = placeId;
    if (S.mode === 'api') apiBackend.watchPlace(placeId);
    else if (S.mode === 'firebase' && fb) fire.watchPlace(placeId);
  }
  function unwatchPlace() {
    watchedPlaceId = null;
    apiBackend.unwatchPlace();
    fire.unwatchPlace();
  }

  return {
    TAGS, MAX_COMMENT, HIDE_AT, TARGET_IMG_BYTES,
    get mode() { return S.mode; }, get ready() { return S.ready; }, get offline() { return S.offline; },
    get uid() { return (currentUser() && currentUser().id) || S.uid; }, get error() { return S.error; },
    init, onChange: (f) => { subs.add(f); return () => subs.delete(f); },
    list, summary, crowdNow, canReview, canCrowd,
    getReviews, getCrowdNow, addReview, deleteReview, reportCrowd, flag, reportReview: flag,
    getGooglePlace, watchPlace, unwatchPlace, compressImage,
  };
})();
