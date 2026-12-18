/* Nghỉ đâu Bách Khoa — Máy chủ Node.js + SQLite database riêng + Google Places/Directions proxy.
 * Không cần cài gói ngoài (dùng sẵn node:sqlite của Node.js >= 22.5).
 * Chạy: node server.js   (mặc định http://localhost:5173)
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { URL } = require('node:url');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;

/* ── 1. Nạp biến môi trường từ .env (nếu có) ── */
function loadEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadEnv();

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '0.0.0.0';
const DB_PATH = path.resolve(ROOT, process.env.DB_PATH || 'data/nghidau.db');
const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(ROOT, process.env.UPLOADS_DIR)
  : path.join(path.dirname(DB_PATH), 'uploads');
const GOOGLE_API_KEY = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
const GOOGLE_CACHE_TTL_MS = Math.max(1, Number(process.env.GOOGLE_CACHE_TTL_HOURS || 24)) * 3600 * 1000;

const CROWD_WINDOW_MS = 60 * 60 * 1000;
const CROWD_GAP_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const HIDE_AT_FLAGS = 3;
const MAX_COMMENT = 300;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_TAGS = new Set(['Yên tĩnh', 'Có ổ điện', 'Có chỗ ngồi', 'Rẻ', 'Mát', 'Đông', 'Wifi tốt', 'Sạch sẽ']);

/* ── 2. Khởi tạo SQLite database riêng ── */
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
const schemaSql = fs.readFileSync(path.join(ROOT, 'db', 'schema.sql'), 'utf8');
db.exec(schemaSql);

// Nạp danh sách placeId hợp lệ từ js/data.js
const validPlaceIds = (() => {
  try {
    const box = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), box);
    return new Set((box.window.HUST_DATA?.places || []).map((p) => p.id));
  } catch (e) {
    return new Set();
  }
})();

// Tự động nạp đánh giá khởi tạo của "Nhóm khảo sát" vào bảng reviews lần đầu
function seedInitialReviews() {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM reviews WHERE is_seed = 1').get();
  if (existing && existing.c > 0) return;
  const seedFile = path.join(ROOT, 'js', 'seed-reviews.js');
  if (!fs.existsSync(seedFile)) return;
  try {
    const box = { window: {} };
    vm.runInNewContext(fs.readFileSync(seedFile, 'utf8'), box);
    const list = box.window.HUST_SEED_REVIEWS || [];
    const ins = db.prepare(`
      INSERT OR IGNORE INTO reviews
        (id, place_id, user_id, author_name, is_seed, rating, tags_json, comment, crowd, photo_url, day_vn, created_at)
      VALUES (?, ?, NULL, ?, 1, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of list) {
      ins.run(
        String(r.id),
        String(r.placeId),
        String(r.author || 'Nhóm khảo sát'),
        Number(r.rating) || 4,
        JSON.stringify(Array.isArray(r.tags) ? r.tags : []),
        String(r.comment || ''),
        [1, 2, 3].includes(r.crowd) ? r.crowd : null,
        r.photo || null,
        String(r.day || '20261208'),
        Number(r.t) || Date.now()
      );
    }
    console.log(`[DB] Đã nạp ${list.length} đánh giá khởi tạo vào SQLite.`);
  } catch (e) {
    console.warn('[DB] Không nạp được seed reviews:', e.message);
  }
}
seedInitialReviews();

/* ── 3. Tiện ích bảo mật, thời gian, HTTP ── */
function ymdVN(ms) {
  const d = new Date((ms || Date.now()) + 7 * 3600 * 1000);
  return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expBuf = Buffer.from(expected, 'hex');
  return actual.length === expBuf.length && crypto.timingSafeEqual(actual, expBuf);
}
function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}
function isHttpsReq(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}
function setCookie(res, name, val, maxAgeSec, httpOnly = true, secure = false) {
  const parts = [`${name}=${encodeURIComponent(val)}`, 'Path=/', 'SameSite=Lax'];
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  if (maxAgeSec != null) parts.push(`Max-Age=${maxAgeSec}`);
  const prev = res.getHeader('Set-Cookie');
  const arr = Array.isArray(prev) ? prev : prev ? [prev] : [];
  arr.push(parts.join('; '));
  res.setHeader('Set-Cookie', arr);
}
function getAuthToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return parseCookies(req).nghidau_sid || '';
}
function getSessionUser(req) {
  const token = getAuthToken(req);
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.email, u.display_name, u.created_at, s.expires_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { id: row.id, email: row.email, displayName: row.display_name, createdAt: row.created_at };
}
function ensureClientKey(req, res, user) {
  if (user) return `user:${user.id}`;
  const cookies = parseCookies(req);
  let cid = cookies.nghidau_cid || req.headers['x-client-id'] || '';
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(cid)) {
    cid = crypto.randomBytes(12).toString('hex');
    setCookie(res, 'nghidau_cid', cid, 365 * 24 * 3600, true, isHttpsReq(req));
  }
  return `client:${cid}`;
}
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}
function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Dữ liệu gửi lên quá lớn.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Dữ liệu JSON không hợp lệ.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

/* ── 4. Truy vấn Review & Mức đông từ SQLite ── */
function mapReviewRow(row, currentUser, reporterKey) {
  let tags = [];
  try { tags = JSON.parse(row.tags_json || '[]'); } catch { tags = []; }
  return {
    id: row.id,
    placeId: row.place_id,
    rating: row.rating,
    tags,
    comment: row.comment,
    crowd: row.crowd || null,
    photo: row.photo_url || null,
    author: row.author_name,
    isSeed: !!row.is_seed,
    uid: row.user_id || (row.is_seed ? 'seed-team' : 'anon'),
    mine: !!(currentUser && row.user_id === currentUser.id),
    day: row.day_vn,
    t: row.created_at,
    flagCount: row.flag_count || 0,
    flaggedByMe: !!row.flagged_by_me,
  };
}

function queryPlaceReviews(placeId, currentUser, reporterKey, limit) {
  const rows = db.prepare(`
    SELECT r.*,
      (SELECT COUNT(*) FROM review_flags f WHERE f.review_id = r.id) AS flag_count,
      EXISTS(SELECT 1 FROM review_flags f WHERE f.review_id = r.id AND f.reporter_key = ?) AS flagged_by_me
    FROM reviews r
    WHERE r.place_id = ?
    ORDER BY r.created_at DESC
  `).all(reporterKey, placeId);
  const visible = rows
    .filter((r) => (r.flag_count || 0) < HIDE_AT_FLAGS && !r.flagged_by_me)
    .map((r) => mapReviewRow(r, currentUser, reporterKey));
  const summary = visible.length
    ? { avg: visible.reduce((s, r) => s + r.rating, 0) / visible.length, count: visible.length }
    : { avg: 0, count: 0 };
  return {
    reviews: limit > 0 ? visible.slice(0, limit) : visible,
    total: visible.length,
    summary,
  };
}

function computeCrowdNow(placeId, now) {
  now = now || Date.now();
  const since = now - CROWD_WINDOW_MS;
  const rows = db.prepare(`
    SELECT level, created_at AS t FROM crowd_reports WHERE place_id = ? AND created_at >= ?
    UNION ALL
    SELECT r.crowd AS level, r.created_at AS t FROM reviews r
    WHERE r.place_id = ? AND r.crowd IS NOT NULL AND r.is_seed = 0 AND r.created_at >= ?
      AND (SELECT COUNT(*) FROM review_flags f WHERE f.review_id = r.id) < ?
    ORDER BY t DESC
  `).all(placeId, since, placeId, since, HIDE_AT_FLAGS);
  if (!rows.length) return null;
  const cnt = { 1: 0, 2: 0, 3: 0 };
  for (const r of rows) if (cnt[r.level] != null) cnt[r.level]++;
  let level = rows[0].level;
  for (const l of [1, 2, 3]) if (cnt[l] > cnt[level]) level = l;
  return { level, n: rows.length, minsAgo: Math.max(0, Math.round((now - rows[0].t) / 60000)) };
}

function checkCanReview(placeId, user) {
  if (!user) return { ok: false, needLogin: true, reason: 'Hãy đăng nhập để viết đánh giá và lưu vào hệ thống.' };
  const today = ymdVN();
  const hit = db.prepare('SELECT 1 FROM reviews WHERE user_id = ? AND place_id = ? AND day_vn = ?').get(user.id, placeId, today);
  return hit ? { ok: false, reason: 'Hôm nay bạn đã đánh giá nơi này rồi — mai quay lại nhé.' } : { ok: true };
}

function checkCanCrowd(placeId, reporterKey) {
  const last = db.prepare('SELECT level, created_at FROM crowd_reports WHERE place_id = ? AND reporter_key = ? ORDER BY created_at DESC LIMIT 1')
    .get(placeId, reporterKey);
  if (!last) return { ok: true };
  const wait = CROWD_GAP_MS - (Date.now() - last.created_at);
  return wait > 0 ? { ok: false, waitMin: Math.ceil(wait / 60000), level: last.level } : { ok: true };
}

function savePhotoDataUrl(placeId, reviewId, dataUrl) {
  const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw Object.assign(new Error('Định dạng ảnh không hợp lệ (chỉ nhận JPEG/PNG/WebP).'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
    throw Object.assign(new Error('Ảnh vượt quá giới hạn 2 MB.'), { status: 400 });
  }
  const safePlace = placeId.replace(/[^a-zA-Z0-9_-]/g, '');
  const ext = m[1].includes('png') ? 'png' : m[1].includes('webp') ? 'webp' : 'jpg';
  const dir = path.join(UPLOADS_DIR, 'reviews', safePlace);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${reviewId}.${ext}`;
  fs.writeFileSync(path.join(dir, filename), buf);
  return `/uploads/reviews/${safePlace}/${filename}`;
}

/* ── 5. Google Places API (New) & Walking Route Proxy ── */
async function fetchGooglePlaceInfo(placeId, name, lat, lng, forceRefresh) {
  const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((name || placeId) + ' Đại học Bách khoa Hà Nội')}`;
  const now = Date.now();
  if (!forceRefresh) {
    const cached = db.prepare('SELECT payload_json, fetched_at FROM google_places_cache WHERE place_id = ?').get(placeId);
    if (cached && now - cached.fetched_at < GOOGLE_CACHE_TTL_MS) {
      const parsed = JSON.parse(cached.payload_json);
      // Tự làm mới 1 lần nếu bản cache cũ chưa lấy Place Details (schemaVersion < 2)
      if (parsed && parsed.schemaVersion === 2) {
        return { configured: true, cached: true, fetchedAt: cached.fetched_at, googleMapsSearchUrl: searchUrl, data: parsed };
      }
    }
  }
  if (!GOOGLE_API_KEY) {
    return {
      configured: false,
      cached: false,
      googleMapsSearchUrl: searchUrl,
      message: 'Chưa cấu hình GOOGLE_MAPS_API_KEY trong file .env.',
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    // Bước 1: Text Search (New) tìm placeId chính xác của Google
    const body = {
      textQuery: `${name} Đại học Bách khoa Hà Nội`,
      languageCode: 'vi',
      maxResultCount: 1,
    };
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: 450.0 } };
    }
    const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_API_KEY,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.currentOpeningHours,places.priceLevel,places.googleMapsUri',
      },
      body: JSON.stringify(body),
    });
    const json = await resp.json();
    if (!resp.ok) {
      const detail = json?.error?.message || `HTTP ${resp.status}`;
      throw new Error(`Google Places API lỗi: ${detail}`);
    }
    let p = (json.places && json.places[0]) || null;

    // Bước 2: Gọi Place Details (New) để lấy đầy đủ 5 bài đánh giá chi tiết (reviews không có trong searchText)
    if (p && p.id) {
      try {
        const detResp = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.id)}?languageCode=vi`, {
          method: 'GET',
          signal: ctrl.signal,
          headers: {
            'X-Goog-Api-Key': GOOGLE_API_KEY,
            'X-Goog-FieldMask': 'id,displayName,formattedAddress,rating,userRatingCount,reviews,currentOpeningHours,priceLevel,googleMapsUri',
          },
        });
        if (detResp.ok) {
          const det = await detResp.json();
          if (det && det.id) p = Object.assign({}, p, det);
        }
      } catch {
        /* giữ dữ liệu từ searchText nếu Place Details tạm lỗi */
      }
    }

    const normalized = p ? {
      schemaVersion: 2,
      found: true,
      googlePlaceId: p.id || null,
      name: p.displayName?.text || name,
      address: p.formattedAddress || '',
      rating: typeof p.rating === 'number' ? p.rating : null,
      userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
      openNow: p.currentOpeningHours?.openNow ?? null,
      weekdayDescriptions: p.currentOpeningHours?.weekdayDescriptions || [],
      priceLevel: p.priceLevel || null,
      googleMapsUri: p.googleMapsUri || searchUrl,
      reviews: (p.reviews || []).slice(0, 5).map((rv, idx) => ({
        id: `g_${placeId}_${idx}`,
        author: rv.authorAttribution?.displayName || 'Người dùng',
        rating: rv.rating || 5,
        relativeTime: rv.relativePublishTimeDescription || '',
        publishTime: rv.publishTime || null,
        text: rv.text?.text || rv.originalText?.text || '',
      })),
    } : { schemaVersion: 2, found: false, googleMapsUri: searchUrl, reviews: [] };

    db.prepare(`
      INSERT INTO google_places_cache (place_id, google_place_id, payload_json, fetched_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(place_id) DO UPDATE SET google_place_id = excluded.google_place_id, payload_json = excluded.payload_json, fetched_at = excluded.fetched_at
    `).run(placeId, normalized.googlePlaceId || null, JSON.stringify(normalized), now);

    return { configured: true, cached: false, fetchedAt: now, googleMapsSearchUrl: searchUrl, data: normalized };
  } finally {
    clearTimeout(timer);
  }
}

function decodePolyline(str) {
  let idx = 0, lat = 0, lng = 0;
  const coords = [];
  while (idx < str.length) {
    let b, shift = 0, result = 0;
    do { b = str.charCodeAt(idx++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);
    shift = 0; result = 0;
    do { b = str.charCodeAt(idx++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);
    coords.push([lat / 1e5, lng / 1e5]);
  }
  return coords;
}

const routeCache = new Map();
async function fetchWalkRoute(fromLat, fromLng, toLat, toLng) {
  const key = `${fromLat.toFixed(5)},${fromLng.toFixed(5)}->${toLat.toFixed(5)},${toLng.toFixed(5)}`;
  const hit = routeCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.val;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    if (GOOGLE_API_KEY) {
      const gUrl = `https://maps.googleapis.com/maps/api/directions/json?origin=${fromLat},${fromLng}&destination=${toLat},${toLng}&mode=walking&language=vi&key=${encodeURIComponent(GOOGLE_API_KEY)}`;
      const r = await fetch(gUrl, { signal: ctrl.signal });
      const j = await r.json();
      if (j.status === 'OK' && j.routes && j.routes[0]) {
        const leg = j.routes[0].legs[0];
        const coords = decodePolyline(j.routes[0].overview_polyline.points);
        const steps = (leg.steps || []).map((s) => ({
          text: String(s.html_instructions || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          meters: s.distance?.value || 0,
          near: '',
          covered: false,
        }));
        const val = { coords, meters: leg.distance.value, durationSec: leg.duration.value, src: 'google', steps };
        routeCache.set(key, { at: Date.now(), val });
        return val;
      }
    }
    const oUrl = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=true`;
    const r = await fetch(oUrl, { signal: ctrl.signal });
    const j = await r.json();
    if (j.code !== 'Ok' || !j.routes || !j.routes[0]) throw new Error('Không tìm được tuyến đi bộ.');
    const rt = j.routes[0];
    const coords = rt.geometry.coordinates.map((c) => [c[1], c[0]]);
    const val = { coords, meters: rt.distance, durationSec: rt.duration, src: 'osrm', steps: [] };
    routeCache.set(key, { at: Date.now(), val });
    return val;
  } finally {
    clearTimeout(timer);
  }
}

/* ── 6. Router API & Static File Server ── */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

async function handleApi(req, res, url) {
  const user = getSessionUser(req);
  const reporterKey = ensureClientKey(req, res, user);
  const pathname = url.pathname;

  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      db: 'sqlite',
      googleEnabled: Boolean(GOOGLE_API_KEY),
      user,
    });
  }

  /* ── Auth ── */
  if (pathname === '/api/auth/me' && req.method === 'GET') {
    return sendJson(res, 200, { user });
  }

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const body = await readJsonBody(req, 64 * 1024);
    const displayName = String(body.displayName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (displayName.length < 2 || displayName.length > 40) {
      return sendJson(res, 400, { error: 'Tên hiển thị cần từ 2 đến 40 ký tự.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: 'Email không hợp lệ.' });
    }
    if (password.length < 6 || password.length > 100) {
      return sendJson(res, 400, { error: 'Mật khẩu cần tối thiểu 6 ký tự.' });
    }
    const dup = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (dup) return sendJson(res, 409, { error: 'Email này đã được đăng ký — hãy chuyển sang Đăng nhập.' });

    const uid = 'u_' + crypto.randomBytes(8).toString('hex');
    const now = Date.now();
    db.prepare('INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uid, email, displayName, hashPassword(password), now);
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(token, uid, now, now + SESSION_TTL_MS);
    setCookie(res, 'nghidau_sid', token, Math.floor(SESSION_TTL_MS / 1000), true, isHttpsReq(req));
    return sendJson(res, 201, { user: { id: uid, email, displayName, createdAt: now }, token });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await readJsonBody(req, 64 * 1024);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const row = db.prepare('SELECT id, email, display_name, password_hash, created_at FROM users WHERE email = ?').get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendJson(res, 401, { error: 'Email hoặc mật khẩu không đúng.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(token, row.id, now, now + SESSION_TTL_MS);
    setCookie(res, 'nghidau_sid', token, Math.floor(SESSION_TTL_MS / 1000), true, isHttpsReq(req));
    return sendJson(res, 200, {
      user: { id: row.id, email: row.email, displayName: row.display_name, createdAt: row.created_at },
      token,
    });
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = getAuthToken(req);
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    setCookie(res, 'nghidau_sid', '', 0, true, isHttpsReq(req));
    return sendJson(res, 200, { ok: true });
  }

  /* ── Reviews & Crowd ── */
  if (pathname === '/api/reviews/summary' && req.method === 'GET') {
    const allRevs = db.prepare(`
      SELECT r.id, r.place_id, r.rating, r.user_id, r.day_vn,
        (SELECT COUNT(*) FROM review_flags f WHERE f.review_id = r.id) AS flag_count,
        EXISTS(SELECT 1 FROM review_flags f WHERE f.review_id = r.id AND f.reporter_key = ?) AS flagged_by_me
      FROM reviews r
    `).all(reporterKey);
    const agg = {};
    const reviewedToday = [];
    const today = ymdVN();
    for (const r of allRevs) {
      if (user && r.user_id === user.id && r.day_vn === today) reviewedToday.push(r.place_id);
      if ((r.flag_count || 0) >= HIDE_AT_FLAGS || r.flagged_by_me) continue;
      if (!agg[r.place_id]) agg[r.place_id] = { sum: 0, count: 0 };
      agg[r.place_id].sum += r.rating;
      agg[r.place_id].count += 1;
    }
    const summaries = {};
    for (const [pid, v] of Object.entries(agg)) {
      summaries[pid] = { avg: v.sum / v.count, count: v.count };
    }
    const now = Date.now();
    const recentPlaceRows = db.prepare(`
      SELECT DISTINCT place_id FROM crowd_reports WHERE created_at >= ?
      UNION
      SELECT DISTINCT place_id FROM reviews WHERE crowd IS NOT NULL AND is_seed = 0 AND created_at >= ?
    `).all(now - CROWD_WINDOW_MS, now - CROWD_WINDOW_MS);
    const crowd = {};
    for (const r of recentPlaceRows) {
      const c = computeCrowdNow(r.place_id, now);
      if (c) crowd[r.place_id] = c;
    }
    const myCrowd = db.prepare(`
      SELECT place_id, level, MAX(created_at) AS t FROM crowd_reports
      WHERE reporter_key = ? AND created_at >= ?
      GROUP BY place_id
    `).all(reporterKey, now - CROWD_GAP_MS);
    const crowdWait = {};
    for (const r of myCrowd) {
      const wait = CROWD_GAP_MS - (now - r.t);
      if (wait > 0) crowdWait[r.place_id] = { waitMin: Math.ceil(wait / 60000), level: r.level };
    }
    return sendJson(res, 200, { summaries, crowd, reviewedToday, crowdWait });
  }

  if (pathname === '/api/reviews' && req.method === 'GET') {
    const placeId = url.searchParams.get('placeId') || '';
    const limit = Number(url.searchParams.get('limit') || 0);
    if (!placeId) return sendJson(res, 400, { error: 'Thiếu placeId.' });
    const resData = queryPlaceReviews(placeId, user, reporterKey, limit);
    return sendJson(res, 200, {
      reviews: resData.reviews,
      total: resData.total,
      summary: resData.summary,
      canReview: checkCanReview(placeId, user),
      crowdNow: computeCrowdNow(placeId),
      canCrowd: checkCanCrowd(placeId, reporterKey),
    });
  }

  if (pathname === '/api/reviews' && req.method === 'POST') {
    if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập để đăng đánh giá.' });
    const body = await readJsonBody(req, 4 * 1024 * 1024);
    const placeId = String(body.placeId || '').trim();
    if (!placeId || (validPlaceIds.size && !validPlaceIds.has(placeId))) {
      return sendJson(res, 400, { error: 'Địa điểm không hợp lệ.' });
    }
    const can = checkCanReview(placeId, user);
    if (!can.ok) return sendJson(res, 429, { error: can.reason });

    const rating = Math.round(Number(body.rating));
    if (!(rating >= 1 && rating <= 5)) return sendJson(res, 400, { error: 'Hãy chọn số sao từ 1 đến 5.' });
    const tags = Array.isArray(body.tags) ? body.tags.filter((t) => ALLOWED_TAGS.has(t)).slice(0, 6) : [];
    const comment = String(body.comment || '').trim().slice(0, MAX_COMMENT);
    const crowd = [1, 2, 3].includes(Number(body.crowd)) ? Number(body.crowd) : null;
    const id = 'rv_' + crypto.randomBytes(8).toString('hex');
    const now = Date.now();
    const day = ymdVN(now);
    let photoUrl = null;
    if (body.photoDataUrl) photoUrl = savePhotoDataUrl(placeId, id, body.photoDataUrl);

    db.prepare(`
      INSERT INTO reviews (id, place_id, user_id, author_name, is_seed, rating, tags_json, comment, crowd, photo_url, day_vn, created_at)
      VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, placeId, user.id, user.displayName, rating, JSON.stringify(tags), comment, crowd, photoUrl, day, now);

    const row = db.prepare('SELECT *, 0 AS flag_count, 0 AS flagged_by_me FROM reviews WHERE id = ?').get(id);
    return sendJson(res, 201, {
      review: mapReviewRow(row, user, reporterKey),
      crowdNow: computeCrowdNow(placeId, now),
    });
  }

  const revMatch = /^\/api\/reviews\/([a-zA-Z0-9_-]+)(\/flag)?$/.exec(pathname);
  if (revMatch) {
    const revId = revMatch[1];
    const isFlag = Boolean(revMatch[2]);
    if (isFlag && req.method === 'POST') {
      const exists = db.prepare('SELECT id, user_id FROM reviews WHERE id = ?').get(revId);
      if (!exists) return sendJson(res, 404, { error: 'Không tìm thấy đánh giá.' });
      if (user && exists.user_id === user.id) return sendJson(res, 400, { error: 'Không thể tự báo cáo đánh giá của chính bạn.' });
      db.prepare('INSERT OR IGNORE INTO review_flags (review_id, reporter_key, created_at) VALUES (?, ?, ?)')
        .run(revId, reporterKey, Date.now());
      const c = db.prepare('SELECT COUNT(*) AS n FROM review_flags WHERE review_id = ?').get(revId);
      return sendJson(res, 200, { ok: true, flags: c.n, hidden: c.n >= HIDE_AT_FLAGS });
    }
    if (!isFlag && req.method === 'DELETE') {
      if (!user) return sendJson(res, 401, { error: 'Vui lòng đăng nhập.' });
      const row = db.prepare('SELECT id, user_id, photo_url FROM reviews WHERE id = ?').get(revId);
      if (!row) return sendJson(res, 404, { error: 'Không tìm thấy đánh giá.' });
      if (row.user_id !== user.id) return sendJson(res, 403, { error: 'Bạn chỉ có thể xóa đánh giá của chính mình.' });
      db.prepare('DELETE FROM reviews WHERE id = ?').run(revId);
      if (row.photo_url && row.photo_url.startsWith('/uploads/')) {
        const fp = path.join(UPLOADS_DIR, row.photo_url.slice('/uploads/'.length));
        try { if (fp.startsWith(UPLOADS_DIR) && fs.existsSync(fp)) fs.unlinkSync(fp); } catch {}
      }
      return sendJson(res, 200, { ok: true });
    }
  }

  if (pathname === '/api/crowd' && req.method === 'GET') {
    const placeId = url.searchParams.get('placeId') || '';
    if (!placeId) return sendJson(res, 400, { error: 'Thiếu placeId.' });
    return sendJson(res, 200, { crowdNow: computeCrowdNow(placeId), canCrowd: checkCanCrowd(placeId, reporterKey) });
  }

  if (pathname === '/api/crowd' && req.method === 'POST') {
    const body = await readJsonBody(req, 16 * 1024);
    const placeId = String(body.placeId || '').trim();
    const level = Number(body.level);
    if (!placeId || (validPlaceIds.size && !validPlaceIds.has(placeId))) {
      return sendJson(res, 400, { error: 'Địa điểm không hợp lệ.' });
    }
    if (![1, 2, 3].includes(level)) return sendJson(res, 400, { error: 'Mức đông phải là 1 (Vắng), 2 (Vừa) hoặc 3 (Đông).' });
    const can = checkCanCrowd(placeId, reporterKey);
    if (!can.ok) return sendJson(res, 429, { error: `Bạn vừa báo nơi này rồi — báo lại sau ${can.waitMin} phút nhé.` });

    const now = Date.now();
    const slot = Math.floor(now / CROWD_GAP_MS);
    const id = 'cr_' + crypto.randomBytes(8).toString('hex');
    try {
      db.prepare('INSERT INTO crowd_reports (id, place_id, level, reporter_key, slot, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, placeId, level, reporterKey, slot, now);
    } catch {
      return sendJson(res, 429, { error: 'Bạn đã báo mức đông cho nơi này trong 15 phút gần đây.' });
    }
    return sendJson(res, 201, { ok: true, crowdNow: computeCrowdNow(placeId, now), canCrowd: checkCanCrowd(placeId, reporterKey) });
  }

  /* ── Google Places API (New) proxy + SQLite cache ── */
  const gMatch = /^\/api\/google-place\/([a-zA-Z0-9_-]+)$/.exec(pathname);
  if (gMatch && req.method === 'GET') {
    const placeId = gMatch[1];
    const name = url.searchParams.get('name') || placeId;
    const lat = Number(url.searchParams.get('lat'));
    const lng = Number(url.searchParams.get('lng'));
    const refresh = url.searchParams.get('refresh') === '1';
    try {
      const out = await fetchGooglePlaceInfo(placeId, name, lat, lng, refresh);
      return sendJson(res, 200, out);
    } catch (err) {
      return sendJson(res, 502, { configured: true, error: err.message });
    }
  }

  /* ── Walking Route Proxy (Google Directions mode=walking / OSRM foot) ── */
  if (pathname === '/api/walk-route' && req.method === 'GET') {
    const fromLat = Number(url.searchParams.get('fromLat'));
    const fromLng = Number(url.searchParams.get('fromLng'));
    const toLat = Number(url.searchParams.get('toLat'));
    const toLng = Number(url.searchParams.get('toLng'));
    if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
      return sendJson(res, 400, { error: 'Tọa độ không hợp lệ.' });
    }
    try {
      const rt = await fetchWalkRoute(fromLat, fromLng, toLat, toLng);
      return sendJson(res, 200, rt);
    } catch (err) {
      return sendJson(res, 502, { error: err.message });
    }
  }

  return sendJson(res, 404, { error: 'API không tồn tại.' });
}

function serveStatic(req, res, url) {
  let reqPath = decodeURIComponent(url.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  // Phục vụ ảnh upload đánh giá từ data/uploads/
  if (reqPath.startsWith('/uploads/')) {
    const rel = reqPath.slice('/uploads/'.length);
    const full = path.resolve(UPLOADS_DIR, rel);
    if (!full.startsWith(UPLOADS_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404); return res.end('Not found');
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=86400' });
    return fs.createReadStream(full).pipe(res);
  }

  // Chặn truy cập trực tiếp tệp nhạy cảm / backend / cấu hình deploy
  const blocked = [
    '/server.js', '/package.json', '/.env', '/.env.example', '/.gitignore',
    '/Dockerfile', '/.dockerignore', '/.node-version', '/render.yaml', '/railway.json',
  ];
  if (blocked.includes(reqPath) || reqPath.startsWith('/data/') || reqPath.startsWith('/db/') || reqPath.startsWith('/.git') || reqPath.startsWith('/tools/')) {
    res.writeHead(403); return res.end('Forbidden');
  }

  const full = path.resolve(ROOT, '.' + reqPath);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  const ext = path.extname(full).toLowerCase();
  const cache = reqPath === '/sw.js' ? 'no-cache' : 'public, max-age=60';
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(full).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      serveStatic(req, res, url);
    } else {
      res.writeHead(405); res.end('Method Not Allowed');
    }
  } catch (err) {
    console.error('[HTTP]', err);
    if (!res.headersSent) sendJson(res, err.status || 500, { error: err.message || 'Lỗi máy chủ nội bộ.' });
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Nghỉ đâu Bách Khoa đang chạy tại http://${HOST}:${PORT}`);
    console.log(`SQLite database: ${DB_PATH}`);
    console.log(`Uploads dir: ${UPLOADS_DIR}`);
    console.log(`Google Places API: ${GOOGLE_API_KEY ? 'ĐÃ BẬT (có GOOGLE_MAPS_API_KEY)' : 'Chưa cấu hình (thêm GOOGLE_MAPS_API_KEY vào .env)'}`);
  });
  const shutdown = () => {
    server.close(() => {
      try { db.close(); } catch {}
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { server, db };
