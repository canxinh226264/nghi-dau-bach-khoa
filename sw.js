/* Service worker: mở được trang và xem danh sách / chi tiết / chỉ đường trong trường khi mạng yếu hoặc mất mạng.
 *  - Tệp của trang: mạng trước, lỗi mạng thì dùng bản đã lưu (luôn lấy bản mới khi có mạng).
 *  - Thư viện (Leaflet, font): lưu lại sau lần tải đầu.
 *  - Ô bản đồ: lưu những ô đã xem (tối đa ~600 ô) để xem lại khi mất mạng.
 *  - Firebase / chỉ đường OSRM: không lưu (luôn cần mạng).
 */
const VERSION = 'v8';
const APP = 'nghidau-app-' + VERSION;
const LIB = 'nghidau-lib-' + VERSION;
const TILES = 'nghidau-tiles';
const MAX_TILES = 600;

const SHELL = [
  './', 'index.html', 'css/style.css',
  'js/i18n.js', 'js/icons.js', 'js/data.js', 'js/survey.js', 'js/seed-reviews.js', 'js/spots.js', 'js/router.js', 'js/paths.js',
  'js/firebase-config.js', 'js/auth.js', 'js/reviews.js', 'js/swarm.js', 'js/app.js',
];
const LIBS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const app = await caches.open(APP);
    await app.addAll(SHELL);
    const lib = await caches.open(LIB);
    await Promise.all(LIBS.map((u) => lib.add(new Request(u, { mode: 'cors' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== APP && k !== LIB && k !== TILES) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

// dọn ô cũ một lần sau khi tải xong cả loạt, không phải sau từng ô
let trimT = 0;
function trimSoon() {
  clearTimeout(trimT);
  trimT = setTimeout(trimTiles, 1500);
}
const freshTiles = new Set();   // ô đã cập nhật trong phiên này: không tải lại nữa

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ô bản đồ OSM: có sẵn thì dùng ngay, đồng thời cập nhật nền (mỗi ô 1 lần / phiên)
  if (url.hostname.endsWith('tile.openstreetmap.org')) {
    e.respondWith((async () => {
      const c = await caches.open(TILES);
      const hit = await c.match(req);
      if (hit && freshTiles.has(req.url)) return hit;
      const net = fetch(req).then((r) => {
        if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); freshTiles.add(req.url); trimSoon(); }
        return r;
      }).catch(() => hit);
      return hit || net;
    })());
    return;
  }

  // thư viện & font: lưu sau lần đầu
  if (/^(unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(LIB);
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') c.put(req, r.clone());
      return r;
    })());
    return;
  }

  // Không cache API backend (auth / SQLite reviews / Google Places) và ảnh upload động
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/'))) {
    return;
  }

  // tệp của trang: mạng trước, mất mạng thì dùng bản đã lưu
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(APP);
      try {
        const r = await fetch(req);
        if (r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') return c.match('index.html');
        throw err;
      }
    })());
  }
});
