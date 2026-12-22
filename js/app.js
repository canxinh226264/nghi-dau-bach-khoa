/* Nghỉ đâu Bách Khoa — logic chính.
 * Quy tắc: thời gian nghỉ >= 1/2 thời gian rảnh  ⇔  (đi + về) <= 1/2 thời gian rảnh.
 * "Về" là về lớp tiếp theo nếu người dùng chọn, không thì quay lại chỗ cũ.
 * Thời gian đi bộ ước tính = khoảng cách đường chim bay × hệ số đường vòng ÷ tốc độ đi bộ;
 * khi bấm "Chỉ đường" thì tính lại theo tuyến thật (đường trong trường / OSRM).
 * Rảnh < 10 phút: chỉ gợi ý mua nước gần nhất hoặc nghỉ ngay tại chỗ.
 */
(function () {
  'use strict';

  const D = window.HUST_DATA;
  const SP = window.HUST_SPOTS;
  const Auth = window.Auth;
  const RV = window.Reviews;
  const Router = window.Router;
  const svg = window.ICONS.svg;
  const I = window.I18N, tr = I.t;            // tr('chữ Việt {0}', x): dịch theo ngôn ngữ đang chọn (js/i18n.js)
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const mqMobile = matchMedia('(max-width: 760px)');
  const isMobile = () => mqMobile.matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── tiện ích ──────────────────────────────────────── */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('nghidau:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('nghidau:' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  function distM(a, b) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  /** Quy đổi quãng đường (m) → phút đi bộ thống nhất (dùng Router.walkMin cho cả danh sách lẫn chỉ đường). */
  const walkMin = (m, isRealWalk, effM) => {
    const dist = isRealWalk ? m : m * D.walk.detour;
    return Router.walkMin(dist, isRealWalk ? (effM || dist) : dist, D.walk.speed);
  };
  const dec = (x) => (I.lang === 'ja' ? x : x.replace('.', ','));   // dấu thập phân
  const mn = (x) => tr('{0}\'', x);                                  // 15 → 15' / 15分
  const fmtDist = (m) => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : dec((m / 1000).toFixed(1)) + ' km');
  const fmtMin = (x) => (Number.isInteger(x) ? String(x) : dec(x.toFixed(1)));
  const fmtClock = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const fmtAvg = (v) => dec(v.toFixed(1));
  const addMin = (d, m) => new Date(d.getTime() + m * 60000);
  function timeAgo(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return tr('vừa xong');
    if (m < 60) return tr('{0} phút trước', m);
    const h = Math.round(m / 60);
    if (h < 24) return tr('{0} giờ trước', h);
    const d = Math.round(h / 24);
    return d < 30 ? tr('{0} ngày trước', d) : new Date(t).toLocaleDateString(I.lang === 'ja' ? 'ja-JP' : 'vi-VN');
  }
  const fmtDate = (iso) => { const p = String(iso).split('-'); return p.length !== 3 ? iso : I.lang === 'ja' ? p.join('/') : p[2] + '/' + p[1] + '/' + p[0]; };
  function starsHTML(v, big) {
    const pct = clamp((v / 5) * 100, 0, 100);
    return '<span class="stars' + (big ? ' is-big' : '') + '" aria-label="' + tr('{0} trên 5 sao', fmtAvg(v)) + '">' +
      '<span class="stars-on" style="width:' + pct + '%">★★★★★</span>★★★★★</span>';
  }

  const needById = Object.fromEntries(D.needs.map((n) => [n.id, n]));
  const placeById = new Map(D.places.map((p) => [p.id, p]));
  const dormById = new Map(D.dorms.map((d) => [d.id, d]));
  const kindOf = (p) => D.kinds[p.kind] || D.kinds.hall;
  const filterById = Object.fromEntries(SP.FILTERS.map((f) => [f.id, f]));
  const crowdL = (lv) => tr(SP.LABEL.crowd[lv]);
  const landmarks = D.places.map((p) => ({ name: p.short || p.name, lat: p.lat, lng: p.lng }));

  /* ── trạng thái ────────────────────────────────────── */
  const state = {
    T: clamp(Number(store.get('T', 30)) || 30, 1, 240),
    needs: new Set((store.get('needs', []) || []).filter((n) => needById[n])),
    originId: store.get('origin', 'D3'),
    custom: null,
    nextId: store.get('next', ''),          // '' = quay lại chỗ cũ
    room: store.get('room', ''),
    inKtx: !!store.get('ktx', false),
    ktxId: store.get('ktxId', 'KTX-B6'),
    filters: new Set((store.get('filters', []) || []).filter((f) => filterById[f])),
    sort: store.get('sort', 'best'),
    q: '',
    selected: null,
    results: [],
    needCounts: {},
    closed: 0,
    short: false,
    route: null,
    gps: false,
    showAllReviews: false,
  };
  if (!placeById.has(state.originId) && !dormById.has(state.originId)) state.originId = 'D3';
  if (state.nextId && !placeById.has(state.nextId)) state.nextId = '';
  if (!dormById.has(state.ktxId)) state.ktxId = 'KTX-B6';
  if (state.sort === 'near') state.sort = 'near-me';
  if (!['best', 'near-next', 'near-me', 'longest', 'rating', 'calm'].includes(state.sort)) state.sort = 'best';

  /* ── DOM ───────────────────────────────────────────── */
  const els = {
    map: $('#map'), panel: $('#panel'), grip: $('#grip'), head: $('#head'), brandSub: $('#brandSub'),
    scroll: $('#scroll'), viewSearch: $('#viewSearch'), viewDetail: $('#viewDetail'),
    fTime: $('#fTime'), fNeeds: $('#fNeeds'), fWhere: $('#fWhere'), fResults: $('#fResults'),
    tInput: $('#tInput'), tRange: $('#tRange'), tMinus: $('#tMinus'), tPlus: $('#tPlus'), tChips: $('#tChips'), ruleNote: $('#ruleNote'),
    needs: $('#needs'), needsClear: $('#needsClear'),
    where: $('#where'), btnPick: $('#btnPick'), ktx: $('#ktx'), ktxWrap: $('#ktxWrap'), ktxSel: $('#ktxSel'),
    next: $('#next'), room: $('#room'), nextHint: $('#nextHint'),
    resTitle: $('#resTitle'), resSub: $('#resSub'), filters: $('#filters'), sort: $('#sort'),
    q: $('#q'), advice: $('#advice'), list: $('#list'),
    mapCtrl: $('#mapCtrl'), zIn: $('#zIn'), zOut: $('#zOut'), cHome: $('#cHome'), cMe: $('#cMe'), cSwarm: $('#cSwarm'),
    btnAuth: $('#btnAuth'), btnMin: $('#btnMin'), btnLang: $('#btnLang'), fab: $('#fab'), fabCount: $('#fabCount'),
    routeChip: $('#routeChip'), routeChipMain: $('#routeChipMain'), routeChipX: $('#routeChipX'),
    pickBanner: $('#pickBanner'), pickCancel: $('#pickCancel'), toast: $('#toast'), swarm: $('#swarm'),
    ask: $('#ask'), offline: $('#offline'), modal: $('#modal'), modalCard: $('#modalCard'),
  };

  $$('[data-icon]').forEach((el) => { el.innerHTML = svg(el.dataset.icon); });

  /* ── Swarm ─────────────────────────────────────────────
   * Luôn TẮT khi vào app (cả điện thoại lẫn máy tính), kể cả lần trước đã bật.
   * Ai thích thì bấm ✦ để bật đầy đủ trong lần dùng này. */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const swarm = new window.Swarm(els.swarm, {
    enabled: false,
    center: () => visibleCenter(),
    hidden: '.is-min',
    avoidEl: els.panel,
  });
  function syncSwarmBtn() {
    els.cSwarm.classList.toggle('is-on', swarm.enabled);
    els.cSwarm.setAttribute('aria-pressed', String(swarm.enabled));
  }
  syncSwarmBtn();

  /* ── Bản đồ ────────────────────────────────────────── */
  const map = L.map(els.map, { zoomControl: false, minZoom: 14, maxZoom: 19, zoomSnap: 0.5, attributionControl: true });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  map.setView([D.center.lat, D.center.lng], 17);
  map.createPane('routePane').style.zIndex = 450;

  // Nền bản đồ OpenStreetMap (chế độ tối: đảo màu bằng CSS, xem .leaflet-tile-pane trong style.css)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    updateWhenZooming: false,          // không tải ô của các mức zoom trung gian khi đang bay / thu phóng
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);

  const markersLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const markers = new Map();
  let originMarker = null, radiusCircle = null, reachCircle = null, nextMarker = null;

  /* ── hình học màn hình ─────────────────────────────── */
  let panelMin = false;
  const sheet = { state: 'peek', peekH: 260 };

  function sheetHeights() {
    const vh = innerHeight;
    return { peek: clamp(sheet.peekH, 150, Math.round(vh * 0.5)), half: Math.round(vh * 0.56), full: vh - 56 };
  }
  function sheetH() {
    if (!isMobile() || panelMin) return 0;
    return sheetHeights()[sheet.state];
  }
  function insets() {
    if (isMobile()) return { l: 0, t: 0, r: 0, b: sheetH() };
    const r = panelMin ? 0 : els.panel.getBoundingClientRect().right;
    return { l: r, t: 0, r: 64, b: 0 };
  }
  function visibleCenter() {
    const i = insets();
    return { x: (i.l + innerWidth - i.r) / 2, y: (i.t + innerHeight - i.b) / 2 };
  }
  function toScreen(p) {
    const pt = map.latLngToContainerPoint([p.lat, p.lng]);
    return { x: pt.x, y: pt.y };
  }
  function isInView(ll) {
    const p = map.latLngToContainerPoint(ll), i = insets(), s = map.getSize();
    return p.x > i.l + 28 && p.x < s.x - i.r - 28 && p.y > i.t + 28 && p.y < s.y - i.b - 28;
  }
  function panToVisible(ll, zoom, animate) {
    const z = zoom == null ? map.getZoom() : zoom;
    const i = insets(), size = map.getSize();
    const vc = L.point((i.l + size.x - i.r) / 2, (i.t + size.y - i.b) / 2);
    const target = map.project(L.latLng(ll), z);
    const center = map.unproject(target.add(L.point(size.x / 2, size.y / 2).subtract(vc)), z);
    if (animate === false) map.setView(center, z, { animate: false });
    else map.flyTo(center, z, { duration: 0.6 });
  }
  function fitVisible(bounds, maxZoom) {
    const i = insets();
    map.flyToBounds(bounds, {
      paddingTopLeft: [i.l + 40, i.t + (isMobile() ? 70 : 60)],
      paddingBottomRight: [i.r + 40, i.b + 40],
      maxZoom: maxZoom || 18, duration: 0.7,
    });
  }

  /* ── Swarm rebuild (chỉ khi người dùng tự bật ✦) ───── */
  function labelOf(el) {
    const b = el.querySelector('b');
    const s = el.dataset.build || el.getAttribute('aria-label') || el.title || (b && b.textContent) || el.textContent;
    return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 28);
  }
  const section = (el) => (el && el.closest('[data-build]')) || el;
  function rbEl(el, label, o) {
    if (!el) return null;
    return Object.assign({ el, label: tr(label) || labelOf(el), delay: 60 }, o);
  }
  function rbMap(label) {
    return {
      key: 'map', label: tr(label || 'Bản đồ'), veil: 0.45, tone: 'var(--bg)', delay: 60,
      rect: () => {
        const i = insets(), m = 20;
        return { left: i.l + m, top: i.t + m, right: innerWidth - i.r - m, bottom: innerHeight - i.b - m };
      },
    };
  }
  const clip = (t) => { if (t && t.el && !t.clipEl && els.scroll.contains(t.el)) t.clipEl = els.scroll; return t; };
  function rb() {
    if (!swarm.enabled) return;
    swarm.rebuild(Array.prototype.filter.call(arguments, Boolean).map(clip));
  }
  function rbWaves(waves) {
    if (!swarm.enabled) return;
    swarm.rebuildWaves(waves.map((w) => w.filter(Boolean).map(clip)));
  }
  function rbPanelWaves() {
    const kids = state.selected
      ? [els.head, els.viewDetail]
      : [els.head, els.fTime, els.fNeeds, els.fWhere, els.fResults];
    return [
      [rbEl(els.panel, 'Bảng tìm kiếm', { delay: 0 })],
      kids.map((el) => rbEl(el, el === els.viewDetail ? 'Chi tiết' : null, { delay: 220 })),
    ];
  }
  function rbFor(reason, live) {
    const res = rbEl(els.fResults);
    if (reason === 'time') rb(live ? null : rbEl(els.fTime), res);
    else if (reason === 'needs') rb(rbEl(els.fNeeds), res);
    else if (reason === 'origin') rb(rbEl(els.fWhere), res, rbMap('Vị trí của bạn'));
    else if (reason === 'ktx') rb(rbEl(els.fWhere), res);
    else if (reason === 'filter') rb(rbEl(els.list, 'Kết quả'));
  }

  /* ── vị trí hiện tại, lớp tiếp theo & KTX ──────────── */
  // nhãn của điểm tự chọn / GPS: ghép lúc hiển thị để đổi ngôn ngữ là đổi theo
  function customLabel() {
    const c = state.custom, base = tr(c.src === 'gps' ? 'Vị trí hiện tại' : 'Điểm đã chọn');
    return c.near ? tr('{0} · gần {1}', base, tr(c.near)) : base;
  }
  function customShort() {
    const c = state.custom;
    return c.near ? tr('gần {0}', tr(c.near)) : tr(c.src === 'gps' ? 'vị trí hiện tại' : 'điểm đã chọn');
  }
  function getOrigin() {
    if (state.originId === 'custom' && state.custom) {
      return { id: 'custom', name: customLabel(), short: customShort(), lat: state.custom.lat, lng: state.custom.lng, isCustom: true };
    }
    const p = placeById.get(state.originId) || dormById.get(state.originId) || placeById.get('D3');
    return { id: p.id, name: tr(p.name), short: tr(p.short || p.name), lat: p.lat, lng: p.lng };
  }

  /** lớp tiếp theo: null = quay lại chỗ cũ */
  function getNext() {
    if (!state.nextId) return null;
    const p = placeById.get(state.nextId);
    if (!p) return null;
    const room = state.room.trim();
    const short = tr(p.short || p.name);
    let label = short;
    if (room) label = norm(room).startsWith(norm(p.id)) ? room.toUpperCase() : tr('{0} · phòng {1}', short, room);
    return { id: p.id, name: tr(p.name), short, label, lat: p.lat, lng: p.lng };
  }

  function myDormPlace() {
    const d = dormById.get(state.ktxId) || D.dorms[0];
    return {
      id: 'my-dorm', kind: 'dorm', name: tr('Phòng KTX {0} của bạn', d.code), short: tr('Phòng {0}', d.code),
      lat: d.lat, lng: d.lng, needs: ['quiet', 'work'], area: 'campus',
      desc: tr('Về phòng ở {0} để nghỉ trưa, chợp mắt, cất đồ hoặc thay đồ. Thời gian đã tính cả đi về tòa {1} và quay lại.', tr(d.name), d.code),
      tip: 'Nếu ngủ trưa, hãy đặt báo thức sớm hơn giờ phải rời phòng vài phút.',
    };
  }

  /** Rảnh quá ngắn: nghỉ tại chỗ — hoặc nếu tiết sau ở tòa khác thì tới lớp sớm và nghỉ ở đó. */
  function herePlace(o, nx) {
    if (nx && distM(o, nx) >= 40) {
      return {
        id: '__here', kind: 'here', name: tr('Tới lớp sớm, nghỉ ở {0}', nx.short), short: tr('Nghỉ ở {0}', nx.short),
        lat: nx.lat, lng: nx.lng, needs: ['quiet'], toNext: true,
        desc: tr('Thời gian quá ngắn để đi đâu thêm. Đi thẳng tới {0}, ngồi ở sảnh hoặc hành lang, uống nước và thả lỏng tới giờ vào lớp.', nx.label),
        tip: 'Đứng dậy vươn vai, nhìn ra xa 20 giây để mắt đỡ mỏi.',
      };
    }
    return {
      id: '__here', kind: 'here',
      name: o.isCustom ? tr('Nghỉ ngay tại chỗ') : tr('Nghỉ ngay tại {0}', o.name),
      short: 'Tại chỗ', lat: o.lat, lng: o.lng, needs: ['quiet'],
      desc: o.isCustom
        ? tr('Thời gian quá ngắn để đi đâu xa. Tìm một chỗ ngồi gần nhất, uống nước, nhắm mắt thư giãn vài phút.')
        : tr('Thời gian quá ngắn để đi đâu xa. Ngồi lại ở sảnh, hành lang hoặc phòng học trống của {0}, uống nước và thả lỏng vài phút.', o.name),
      tip: 'Đứng dậy vươn vai, nhìn ra xa 20 giây để mắt đỡ mỏi.',
    };
  }

  /* ── Bảng khoảng cách đi bộ thực tế (Dijkstra 1 lần từ gốc & lớp tiếp theo) ── */
  const walkCache = { oKey: '', oMap: new Map(), nKey: '', nMap: new Map(), ext: new Map() };
  const llKey = (p) => p.lat.toFixed(5) + ',' + p.lng.toFixed(5);
  function refreshWalkMaps(o, nx, pool) {
    if (!window.HUST_PATHS) return;
    const oKey = llKey(o) + '|' + pool.length;
    if (walkCache.oKey !== oKey) {
      walkCache.oMap = Router.distancesFrom(o, pool);
      walkCache.oKey = oKey;
    }
    const nKey = nx ? llKey(nx) + '|' + pool.length : '';
    if (walkCache.nKey !== nKey) {
      walkCache.nMap = nx ? Router.distancesFrom(nx, pool) : new Map();
      walkCache.nKey = nKey;
    }
  }
  function realWalkPair(a, b, preMap) {
    if (preMap && preMap.has(b.id)) return preMap.get(b.id);
    const ek = llKey(a) + '->' + llKey(b);
    if (walkCache.ext.has(ek)) return walkCache.ext.get(ek);
    return null;
  }

  /** số phút đi (go), về (back: tới lớp tiếp theo hoặc quay lại), tổng (walk), nghỉ (rest) — tính theo đường đi bộ thật! */
  function measure(p, o, nx) {
    if (p.id === '__here') {
      if (!p.toNext) return { m: 0, go: 0, back: 0, walk: 0, rest: state.T, realWalk: true };
      const w = realWalkPair(o, p, walkCache.oMap);
      const m = w ? w.meters : distM(o, p);
      const go = w ? walkMin(w.meters, true, w.effMeters) : walkMin(m, false);
      return { m, go, back: 0, walk: go, rest: state.T - go, realWalk: !!w };
    }
    const wg = realWalkPair(o, p, walkCache.oMap);
    const m = wg ? wg.meters : distM(o, p);
    const go = wg ? walkMin(wg.meters, true, wg.effMeters) : walkMin(m, false);
    let back = go;
    if (nx) {
      const wb = realWalkPair(nx, p, walkCache.nMap) || realWalkPair(p, nx, null);
      back = wb ? walkMin(wb.meters, true, wb.effMeters) : walkMin(distM(p, nx), false);
    }
    return { m, go, back, walk: go + back, rest: state.T - go - back, realWalk: !!wg };
  }

  /* ── tính kết quả ──────────────────────────────────── */
  function crowdLevel(p) {
    const c = RV.crowdNow(p.id);
    if (c) return c.level;
    const inf = SP.info(p);
    return inf.crowd ? inf.crowd[SP.slotOf(new Date())] || 2 : 2;
  }

  const searchKeys = new Map();
  function searchKey(p) {
    const vi = [p.name, p.short || '', kindOf(p).label];
    const raw = (I.lang === 'vi' ? vi : vi.concat(vi.map((x) => tr(x)))).join(' ');   // tiếng Nhật: tìm được bằng cả hai tên
    let k = searchKeys.get(raw);
    if (k == null) { k = norm(raw); searchKeys.set(raw, k); }
    return k;
  }

  function compute() {
    const o = getOrigin(), nx = getNext();
    const T = state.T;
    const now = new Date();
    const short = T < D.shortBreak;
    const pool = D.places.concat(state.inKtx ? [myDormPlace()] : []);
    refreshWalkMaps(o, nx, pool);
    const q = norm(state.q.trim());
    const counts = Object.fromEntries(D.needs.map((n) => [n.id, 0]));
    const rows = [];
    const promotedPlanB = new Map();   // planBId → tên điểm chính đang đóng cửa (Task A10)
    let closed = 0;

    outer:
    for (const p of pool) {
      const mm = measure(p, o, nx);
      if (mm.m > D.radius) continue;                                   // giới hạn 2 km
      const minRest = p.minRest != null ? p.minRest : kindOf(p).minRest;
      if (mm.walk > T / 2 || mm.rest < minRest) continue;              // nghỉ phải >= 1/2 thời gian rảnh
      if (short && !(p.needs.includes('drink') && ['vending', 'store', 'tea', 'cafe'].includes(p.kind))) continue;
      const inf = SP.info(p);
      const os = SP.openState(inf.hours, now);
      if (!short) for (const f of state.filters) if (!filterById[f].test(inf)) continue outer;
      const match = state.needs.size ? p.needs.filter((n) => state.needs.has(n)).length : 0;
      if (os.open === false) {
        // Điểm chính đang đóng cửa: ghi nhận Plan B để tự đẩy lên trước trong danh sách (Task A10)
        if (!short && (!state.needs.size || match)) {
          const b = SP.planB(p, now);
          if (b && !promotedPlanB.has(b.place.id)) promotedPlanB.set(b.place.id, p.short || p.name);
        }
        if (!q) { closed++; continue; }
      }
      if (!short) for (const n of p.needs) counts[n]++;
      if (!short && state.needs.size && !match) continue;
      if (q && !searchKey(p).includes(q)) continue;
      rows.push(Object.assign({ p, match, inf, os, planBFor: null }, mm));
    }

    // Gắn nhãn Plan B cho các điểm dự phòng của nơi đang đóng cửa (và thêm nếu đủ w ≤ T/2)
    if (!short && promotedPlanB.size) {
      const present = new Set(rows.map((r) => r.p.id));
      for (const r of rows) {
        if (promotedPlanB.has(r.p.id) && r.os.open !== false) r.planBFor = promotedPlanB.get(r.p.id);
      }
      for (const [bid, closedName] of promotedPlanB) {
        if (present.has(bid)) continue;
        const bp = placeById.get(bid);
        if (!bp) continue;
        const mm = measure(bp, o, nx);
        const inf = SP.info(bp), os = SP.openState(inf.hours, now);
        if (mm.m > D.radius || mm.walk > T / 2 || os.open === false) continue;
        const match = state.needs.size ? bp.needs.filter((n) => state.needs.has(n)).length : 0;
        rows.push(Object.assign({ p: bp, match, inf, os, planBFor: closedName }, mm));
      }
    }

    if (short) {
      rows.sort((a, b) => a.walk - b.walk || a.m - b.m);
      rows.splice(3);
      const h = herePlace(o, nx);
      const mm = measure(h, o, nx);
      if (mm.rest >= 0) rows.unshift(Object.assign({ p: h, match: 0, inf: SP.info(h), os: { open: null, text: '' }, planBFor: null }, mm));
    } else {
      const S = state.sort;
      const rating = (r) => RV.summary(r.p.id);
      const crowd = S === 'calm' ? new Map(rows.map((r) => [r.p.id, crowdLevel(r.p)])) : null;   // tính 1 lần, không tính lại mỗi phép so sánh
      rows.sort((a, b) => {
        // Khi có điểm đang đóng cửa, tự đẩy Plan B (đang mở) lên trước trong danh sách (Task A10)
        const pa = a.planBFor ? 1 : 0, pb = b.planBFor ? 1 : 0;
        if (pa !== pb) return pb - pa;
        if (S === 'near-next') return a.back - b.back || a.walk - b.walk || a.m - b.m;
        if (S === 'near-me') return a.go - b.go || a.m - b.m;
        if (S === 'longest') return b.rest - a.rest || a.walk - b.walk || a.m - b.m;
        if (S === 'rating') {
          const ra = rating(a), rb2 = rating(b);
          return (rb2.count ? rb2.avg : -1) - (ra.count ? ra.avg : -1) || rb2.count - ra.count || a.walk - b.walk;
        }
        if (S === 'calm') return crowd.get(a.p.id) - crowd.get(b.p.id) || a.inf.noise - b.inf.noise || a.walk - b.walk;
        return b.match - a.match || a.walk - b.walk || a.m - b.m;
      });
    }
    state.short = short;
    state.results = rows;
    state.needCounts = counts;
    state.closed = closed;
  }

  function rowFor(id) {
    const r = state.results.find((x) => x.p.id === id);
    if (r) return Object.assign({ fits: true }, r);
    const p = id === 'my-dorm' ? myDormPlace() : placeById.get(id);
    if (!p) return null;
    const inf = SP.info(p);
    return Object.assign({ p, match: 0, inf, os: SP.openState(inf.hours, new Date()), fits: false }, measure(p, getOrigin(), getNext()));
  }

  /* ── render: thời gian, nhu cầu ────────────────────── */
  const TIME_CHIPS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
  function buildChoices() {
    els.tChips.innerHTML = TIME_CHIPS.map((t) => '<button type="button" class="chip" data-t="' + t + '">' + mn(t) + '</button>').join('');

    els.needs.innerHTML = D.needs.map((n) =>
      '<button type="button" class="need" data-need="' + n.id + '" style="--c:' + n.color + '" aria-pressed="false">' +
        '<span class="ic">' + svg(n.icon) + '</span>' +
        '<span class="need-txt"><b>' + esc(tr(n.label)) + '</b><small>' + esc(tr(n.hint)) + '</small></span>' +
        '<span class="cnt"></span>' +
      '</button>').join('');

    els.filters.innerHTML = SP.FILTERS.map((f) =>
      '<button type="button" class="chip" data-filter="' + f.id + '" aria-pressed="false">' + esc(tr(f.label)) + '</button>').join('');

    els.ktxSel.innerHTML = D.dorms.map((d) => '<option value="' + d.id + '">' + esc(tr(d.name)) + '</option>').join('');
    els.ktxSel.value = state.ktxId;
  }
  buildChoices();
  els.sort.value = state.sort;

  function renderTime() {
    const T = state.T;
    if (document.activeElement !== els.tInput) els.tInput.value = T;
    els.tRange.value = Math.min(T, 180);
    els.tRange.style.setProperty('--p', ((Math.min(T, 180) - 1) / 179) * 100 + '%');
    $$('.chip', els.tChips).forEach((c) => c.classList.toggle('is-on', Number(c.dataset.t) === T));
    if (state.short) {
      els.ruleNote.textContent = tr('< {0} · mua nước / nghỉ tại chỗ', mn(D.shortBreak));
      els.ruleNote.classList.add('is-warn');
    } else {
      const half = fmtMin(T / 2);
      els.ruleNote.textContent = tr('đi + về ≤ {0} · nghỉ ≥ {0}', mn(half));
      els.ruleNote.classList.remove('is-warn');
    }
  }

  function renderNeeds() {
    $$('.need', els.needs).forEach((b) => {
      const id = b.dataset.need, on = state.needs.has(id);
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
      b.querySelector('.cnt').textContent = state.short ? '–' : state.needCounts[id] || 0;
      b.disabled = state.short;
      b.style.opacity = state.short ? '.5' : '';
    });
    els.needsClear.hidden = !state.needs.size || state.short;
  }

  function renderFilters() {
    $$('.chip', els.filters).forEach((c) => {
      const on = state.filters.has(c.dataset.filter);
      c.classList.toggle('is-on', on);
      c.setAttribute('aria-pressed', String(on));
      c.disabled = state.short;
    });
    els.sort.disabled = state.short;
  }

  /* ── render: danh sách ─────────────────────────────── */
  function crowdBadge(p, compact) {
    const c = RV.crowdNow(p.id);
    if (c) {
      const ago = c.minsAgo ? tr(compact ? '{0}\' trước' : '{0} phút trước', c.minsAgo) : tr('vừa xong');
      return '<span class="crowd-b lv-' + c.level + '" title="' + tr('{0} lượt báo trong 60 phút', c.n) + '">' +
        '<i></i>' + crowdL(c.level) + ' · ' + ago + '</span>';
    }
    // Không có báo cáo trong 60 phút: dùng mức đông khảo sát của Team A, ghi rõ "theo khảo sát" (Task B8)
    const inf = SP.info(p);
    const slot = SP.slotOf(new Date());
    const lv = inf.crowd && inf.crowd[slot];
    if (!lv) return '';
    return '<span class="crowd-b lv-' + lv + ' is-survey" title="' + tr('Mức đông thường gặp vào {0} (dữ liệu khảo sát)', tr(SP.SLOT_LABEL[slot])) + '">' +
      '<i></i>' + crowdL(lv) + ' · ' + tr('theo khảo sát') + '</span>';
  }
  function ratingBadge(p) {
    const s = RV.summary(p.id);
    return s.count ? '<span class="rate-b">★ ' + fmtAvg(s.avg) + ' <small>(' + s.count + ')</small></span>' : '';
  }

  function cardHTML(r) {
    const p = r.p, k = kindOf(p), nx = getNext();
    const shown = state.needs.size && !state.short ? p.needs.filter((n) => state.needs.has(n)) : p.needs;
    const tags = shown.map((n) => '<span class="tg" style="--c:' + needById[n].color + '">' + esc(tr(needById[n].label)) + '</span>').join('');
    // Task A2: hiện rõ "đi X' → nghỉ Y' → về lớp Z'" trên mỗi thẻ kết quả
    let flowTxt;
    if (p.id === '__here') flowTxt = r.go ? tr('đi {0} → nghỉ {1}', mn(r.go), mn(r.rest)) : tr('tại chỗ · nghỉ {0}', mn(r.rest));
    else if (nx) flowTxt = tr('đi {0} → nghỉ {1} → về lớp {2}', mn(r.go), mn(r.rest), mn(r.back));
    else flowTxt = r.go === 0 ? tr('tại chỗ · nghỉ {0}', mn(r.rest)) : tr('đi {0} → nghỉ {1} → về {2}', mn(r.go), mn(r.rest), mn(r.back));
    const active = p.id === state.selected ? ' is-active' : '';
    const cost = p.id === '__here' ? '' : r.inf.cond === 'free' || r.inf.cond === 'card' ? tr('Miễn phí') : '';
    const planBTag = r.planBFor ? '<span class="planb-chip">' + esc(tr('Plan B thay cho {0}', tr(r.planBFor))) + '</span>' : '';
    const quickGo = p.id === '__here' && r.walk === 0 ? '' :
      '<button type="button" class="card-go" data-act="quick-route" data-id="' + esc(p.id) + '" aria-label="' + esc(tr('Chỉ đường tới {0}', tr(p.name))) + '" title="' + tr('Chỉ đường ngay (1 chạm)') + '">' + svg('nav') + '</button>';
    return '<li class="card-row">' +
      '<button type="button" class="card' + active + '" data-id="' + esc(p.id) + '" style="--c:' + k.color + '">' +
        '<span class="pin">' + svg(k.icon) + '</span>' +
        '<span class="card-main">' +
          '<span class="card-title">' + esc(tr(p.name)) + '</span>' +
          '<span class="card-sub">' + esc(tr(k.label)) + (r.m && p.id !== '__here' ? ' · ' + fmtDist(r.m) : '') + (cost ? ' · ' + cost : '') + '</span>' +
          '<span class="card-flow">' + svg('walk') + flowTxt + '</span>' +
          '<span class="tgs">' + planBTag + ratingBadge(p) + crowdBadge(p, true) + tags + '</span>' +
        '</span>' +
        '<span class="card-time"><b>' + mn(r.rest) + '</b><small>' + tr('nghỉ') + '</small></span>' +
      '</button>' + quickGo + '</li>';
  }

  let lastListSig = '';
  function renderList(force) {
    const rows = state.results, n = rows.length, o = getOrigin(), nx = getNext();
    const route = nx ? tr('từ {0} → lớp {1}', o.short, nx.label) : tr('từ {0}', o.short);
    if (state.short) {
      const drinks = rows.filter((r) => r.p.id !== '__here').length;
      els.resTitle.textContent = tr('Gợi ý cho {0} phút', state.T);
      els.resSub.textContent = route;
      els.advice.innerHTML =
        '<div class="advice"><i>' + svg('warn') + '</i><div>' +
          '<b>' + tr('Chỉ có {0} phút — đừng đi xa', state.T) + '</b>' +
          '<p>' + (nx && distM(o, nx) >= 40
            ? tr(drinks ? 'Nên đi thẳng tới {0} rồi nghỉ ở đó, hoặc tạt qua mua nước nếu kịp.' : 'Nên đi thẳng tới {0} rồi nghỉ ở đó.', esc(nx.label))
            : drinks
              ? tr('Nên mua nước ở điểm gần nhất rồi quay lại, hoặc nghỉ ngay tại {0}.', esc(o.short))
              : tr('Không có điểm mua nước nào đủ gần để đi và về kịp. Nghỉ ngay tại {0} là hợp lý nhất.', esc(o.short))) +
          '</p></div></div>';
    } else {
      els.advice.innerHTML = '';
      els.resTitle.textContent = n ? tr('{0} nơi phù hợp', n) : tr('Chưa có nơi phù hợp');
      els.resSub.textContent = route;
    }

    const html = !n
      ? '<li class="empty">' + svg('search') +
          '<div>' + (state.q ? tr('Không có kết quả khớp “{0}”.', esc(state.q)) :
            tr('Với {0} phút rảnh, không có nơi nào vừa nhu cầu vừa đảm bảo nghỉ ≥ ½ thời gian.', state.T)) + '</div>' +
          '<div class="empty-actions">' +
            (state.q ? '<button type="button" class="btn btn-ghost btn-sm" data-act="clear-q">' + tr('Xóa từ khóa') + '</button>' : '') +
            (state.needs.size ? '<button type="button" class="btn btn-ghost btn-sm" data-act="clear-needs">' + tr('Bỏ lọc nhu cầu') + '</button>' : '') +
            (state.filters.size ? '<button type="button" class="btn btn-ghost btn-sm" data-act="clear-filters">' + tr('Bỏ lọc nhanh') + '</button>' : '') +
            (TIME_CHIPS.find((t) => t > state.T) ? '<button type="button" class="btn btn-ghost btn-sm" data-act="time" data-t="' + TIME_CHIPS.find((t) => t > state.T) + '">' + tr('Thử {0} phút', TIME_CHIPS.find((t) => t > state.T)) + '</button>' : '') +
          '</div>' +
        '</li>'
      : rows.map(cardHTML).join('') +
        (state.closed ? '<li class="list-note">' + svg('clock') + tr('Đã ẩn {0} nơi đang đóng cửa lúc này (đã ưu tiên Plan B nếu có).', state.closed) + '</li>' : '');
    // Tránh vẽ lại toàn bộ DOM danh sách khi nội dung không đổi (Task A13)
    if (force || html !== lastListSig) {
      els.list.innerHTML = html;
      lastListSig = html;
    }
    els.fabCount.textContent = n;
  }

  /* ── render: bản đồ ────────────────────────────────── */
  function markerIcon(p, hidden, walk) {
    const k = kindOf(p);
    const badge = walk > 0 ? '<span class="mk-min">' + mn(walk) + '</span>' : '';
    return L.divIcon({
      className: 'mk-wrap',
      html: '<div class="mk' + (hidden ? ' is-hidden' : '') + '" style="--c:' + k.color + '">' + svg(k.icon) + badge + '</div>',
      iconSize: [30, 30], iconAnchor: [15, 15], tooltipAnchor: [0, -14],
    });
  }
  const mkEl = (id) => { const m = markers.get(id); const el = m && m.getElement(); return el ? el.querySelector('.mk') : null; };

  function walkTip(r) {
    const name = tr(r.p.short || r.p.name);
    return r.walk ? tr('{0} · tổng {1} đi bộ', name, mn(r.walk)) : tr('{0} · tại chỗ', name);
  }

  /** Chỉ vẽ marker nằm trong vùng bản đồ đang nhìn (Task A13) và hiện tổng phút đi bộ (Task A2). */
  function renderMarkers(animate) {
    const bounds = map.getBounds ? map.getBounds().pad(0.18) : null;
    const inViewRows = state.results.filter((r) => {
      if (!bounds || r.p.id === state.selected || (state.route && state.route.id === r.p.id)) return true;
      return bounds.contains([r.p.lat, r.p.lng]);
    });
    const want = new Map(inViewRows.map((r) => [r.p.id, r]));
    for (const [id, mk] of markers) {
      if (!want.has(id)) { markersLayer.removeLayer(mk); markers.delete(id); }
    }
    const hide = animate && swarm.enabled;
    for (const r of inViewRows) {
      const tip = esc(walkTip(r));
      let mk = markers.get(r.p.id);
      if (!mk) {
        mk = L.marker([r.p.lat, r.p.lng], { icon: markerIcon(r.p, hide, r.walk), riseOnHover: true, keyboard: true, alt: tr(r.p.name) });
        mk._walk = r.walk;
        mk._tip = tip;
        mk.bindTooltip(tip, { direction: 'top', className: 'mk-tip' });
        const id = r.p.id;
        mk.on('click', () => openDetail(id));
        markersLayer.addLayer(mk);
        markers.set(id, mk);
      } else {
        const ll = mk.getLatLng();
        if (ll.lat !== r.p.lat || ll.lng !== r.p.lng) mk.setLatLng([r.p.lat, r.p.lng]);
        if (mk._walk !== r.walk) {
          mk._walk = r.walk;
          mk.setIcon(markerIcon(r.p, false, r.walk));
          mk._active = false;          // icon mới chưa có lớp is-active
        }
        if (mk._tip !== tip) { mk._tip = tip; mk.setTooltipContent(tip); }
      }
    }
    updateMarkerActive();
  }

  function revealMarker(id) {
    const el = mkEl(id);
    if (!el || !el.classList.contains('is-hidden')) return;
    el.classList.remove('is-hidden');
    el.classList.add('is-pop');
    setTimeout(() => el.classList.remove('is-pop'), 600);
  }
  function revealAllMarkers(stagger) {
    let i = 0;
    for (const id of markers.keys()) {
      if (stagger) setTimeout(() => revealMarker(id), 30 * i++);
      else revealMarker(id);
    }
  }
  function updateMarkerActive() {
    for (const [id, mk] of markers) {
      const on = id === state.selected;
      if (!!mk._active === on) continue;
      mk._active = on;
      const el = mkEl(id);
      if (el) el.classList.toggle('is-active', on);
      mk.setZIndexOffset(on ? 1000 : 0);
    }
  }

  function renderOrigin() {
    const o = getOrigin(), ll = [o.lat, o.lng];
    if (!originMarker) {
      originMarker = L.marker(ll, {
        icon: L.divIcon({ className: 'me-wrap', html: '<div class="me"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }),
        zIndexOffset: 2000, keyboard: false, interactive: false,
      }).addTo(map);
      originMarker.bindTooltip('', { permanent: true, direction: 'right', offset: [12, 0], className: 'me-tip' });
      radiusCircle = L.circle(ll, { radius: D.radius, className: 'radius-2km', weight: 1.4, dashArray: '6 8', fill: false, interactive: false }).addTo(map);
      reachCircle = L.circle(ll, { radius: 50, className: 'reach', weight: 1, interactive: false }).addTo(map);
    }
    originMarker.setLatLng(ll);
    originMarker.setTooltipContent(tr('Bạn ở đây · {0}', esc(o.short)));
    radiusCircle.setLatLng(ll);
    reachCircle.setLatLng(ll);
    const maxWalk = Math.floor(state.T / 4);
    const nx = getNext();
    const hasDistinctNext = !!(nx && distM(o, nx) >= 40);
    reachCircle.setRadius(Math.max(40, (maxWalk * D.walk.speed) / D.walk.detour));
    // Khi có lớp tiếp theo khác tòa hiện tại, vùng thỏa w ≤ T/2 là elip nên ẩn vòng tròn quanh gốc để tránh gây hiểu nhầm
    reachCircle.setStyle({ opacity: hasDistinctNext ? 0 : 0.5, fillOpacity: hasDistinctNext ? 0 : 0.06 });

    if (hasDistinctNext) {
      if (!nextMarker) {
        nextMarker = L.marker([nx.lat, nx.lng], {
          icon: L.divIcon({ className: 'nx-wrap', html: '<div class="nx">' + svg('flag') + '</div>', iconSize: [26, 26], iconAnchor: [6, 24] }),
          zIndexOffset: 1900, keyboard: false, interactive: false,
        }).addTo(map);
        nextMarker.bindTooltip('', { permanent: true, direction: 'right', offset: [10, -12], className: 'nx-tip' });
      }
      nextMarker.setLatLng([nx.lat, nx.lng]);
      nextMarker.setTooltipContent(tr('Tiết sau · {0}', esc(nx.label)));
    } else if (nextMarker) {
      map.removeLayer(nextMarker);
      nextMarker = null;
    }
  }

  /* ── render tổng ───────────────────────────────────── */
  function render(animateMarkers) {
    compute();
    renderTime();
    renderNeeds();
    renderFilters();
    renderList();
    renderOrigin();
    renderMarkers(animateMarkers);
    if (state.selected) {
      const r = rowFor(state.selected);
      if (r) renderDetail(r, true); else closeDetail();
    }
  }

  let persistT = 0;
  function writePersist() {
    store.set('T', state.T);
    store.set('needs', Array.from(state.needs));
    if (state.originId !== 'custom') store.set('origin', state.originId);
    store.set('next', state.nextId);
    store.set('room', state.room);
    store.set('ktx', state.inKtx);
    store.set('ktxId', state.ktxId);
    store.set('filters', Array.from(state.filters));
    store.set('sort', state.sort);
  }
  function persist(immediate) {
    clearTimeout(persistT);
    if (immediate) { writePersist(); return; }
    persistT = setTimeout(writePersist, 300);
  }

  /** reason: 'time' | 'needs' | 'origin' | 'ktx' | 'filter'; live: đang kéo / gõ liên tục.
   *  Kéo thanh thời gian: cập nhật con số ngay lập tức, debounce 150 ms cho tính toán & vẽ lại (Task A13). */
  let liveT = 0;
  function onChange(reason, live) {
    persist(!live);
    if (live) {
      if (reason === 'time') renderTime();
      clearTimeout(liveT);
      liveT = setTimeout(() => applyChange(reason, true), 150);
      return;
    }
    clearTimeout(liveT);
    applyChange(reason, false);
  }
  function applyChange(reason, live) {
    if (reason === 'origin') clearRoute();
    const animate = reason !== 'filter';
    render(animate);
    rbFor(reason, live);
    if (animate) scheduleNodes(live ? 900 : undefined);
    else revealAllMarkers(false);
  }

  /* ── Swarm nodes: con trỏ bay tới các khu vực tìm được ── */
  let nodesTimer = 0, nodesTok = 0, lastSig = '';
  function scheduleNodes(delay) {
    clearTimeout(nodesTimer);
    const tok = ++nodesTok;
    if (!swarm.enabled) { revealAllMarkers(false); return; }
    nodesTimer = setTimeout(() => swarm.whenIdle(1800).then(() => { if (tok === nodesTok) runNodes(false); }), delay == null ? 650 : delay);
  }
  function nodeXY(p) {
    const s = toScreen(p);
    return { x: clamp(s.x + 8, 6, innerWidth - 6), y: clamp(s.y + 9, 6, innerHeight - 6) };
  }
  function runNodes(force) {
    const rows = state.results;
    const top = rows.slice(0, swarm.n);
    const o = getOrigin();
    const sig = state.T + '|' + o.lat + ',' + o.lng + '|' + top.map((r) => r.p.id).join(',');
    if (!force && sig === lastSig) { revealAllMarkers(false); return Promise.resolve(); }
    lastSig = sig;
    if (!swarm.enabled || !top.length) { revealAllMarkers(true); return Promise.resolve(); }

    if (isMobile() && !panelMin && !state.selected && sheet.state !== 'peek') setSheet('peek');

    return new Promise((done) => {
      const go = () => {
        top.forEach((r) => { const el = mkEl(r.p.id); if (el) el.classList.add('is-hidden'); });
        swarm.showNodes(top.map((r) => ({
          label: walkTip(r),
          getXY: () => nodeXY(r.p),
          onArrive: () => revealMarker(r.p.id),
        })), { origin: () => toScreen(o) });
        rows.slice(top.length).forEach((r, i) => setTimeout(() => revealMarker(r.p.id), 400 + i * 22));
        done();
      };
      const pts = top.map((r) => L.latLng(r.p.lat, r.p.lng)).concat([L.latLng(o.lat, o.lng)]);
      if (pts.every(isInView)) { go(); return; }
      let fired = false;
      const fire = () => { if (fired) return; fired = true; setTimeout(go, 60); };
      map.once('moveend', fire);
      setTimeout(fire, 1300);
      fitVisible(L.latLngBounds(pts), 18);
    });
  }

  /* ── Chi tiết khu vực ──────────────────────────────── */
  function infoRow(icon, label, value, est) {
    return '<div class="info-row">' + svg(icon) + '<span class="info-k">' + tr(label) + '</span>' +
      '<span class="info-v">' + value + (est ? ' <em class="est" title="' + tr('Chưa khảo sát thực tế') + '">' + tr('ước tính') + '</em>' : '') + '</span></div>';
  }

  function infoHTML(p, inf, os) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const est = !inf.verified;
    const hours = inf.hours
      ? esc(tr(inf.hours)) + (os.text ? ' · <b class="' + (os.open ? 'ok' : 'bad') + '">' + esc(tr(os.text)) + '</b>' : '') +
        (inf.hoursSource === 'osm' ? ' <em class="est" title="' + tr('Lấy từ OpenStreetMap') + '">OSM</em>' : '')
      : '<span class="muted">' + tr('Chưa có dữ liệu') + '</span>';
    const slot = SP.slotOf(new Date());
    // Hàng chip nhanh trong hộp chi tiết (Task A9): Đang mở/Đã đóng, điều kiện, ổ điện, độ ồn, chi phí, mức đông khung giờ hiện tại
    const quickChips = [
      os.open != null ? '<span class="ichip ' + (os.open ? 'is-ok' : 'is-bad') + '">' + tr(os.open ? 'Đang mở' : 'Đã đóng') + '</span>' : '',
      '<span class="ichip">' + esc(tr(SP.LABEL.cond[inf.cond] || inf.condText)) + '</span>',
      '<span class="ichip">' + tr('Ổ điện: {0}', tr(SP.LABEL.outlet[inf.outlet] || '—')) + '</span>',
      '<span class="ichip">' + tr('Độ ồn: {0}', tr(SP.LABEL.noise[inf.noise] || '—')) + '</span>',
      '<span class="ichip">' + esc(tr(SP.costText(inf.cost))) + '</span>',
      inf.crowd && inf.crowd[slot]
        ? '<span class="ichip lv-' + inf.crowd[slot] + '">' + esc(crowdL(inf.crowd[slot])) + ' (' + tr(SP.SLOT_LABEL[slot]) + ')</span>' : '',
    ].filter(Boolean).join('');
    const head = inf.verified
      ? '<div class="src is-ok">' + svg('shield') + '<span>' + tr('Đã kiểm tra ngày {0}', esc(fmtDate(inf.verifiedAt))) + (inf.by ? ' · ' + esc(inf.by) : '') + '</span></div>'
      : '<div class="src">' + svg('info') + '<span><b>' + tr('Chưa kiểm tra') + '</b> ' + tr('— một số thông tin đang ước tính theo loại địa điểm.') + '</span></div>';
    return '<div class="block"><div class="block-title">' + tr('Thông tin địa điểm') + '</div>' +
      '<div class="info-chips">' + quickChips + '</div>' + head +
      '<div class="info-grid">' +
        infoRow('clock', 'Giờ mở cửa', hours, false) +
        infoRow('door', 'Điều kiện', esc(tr(inf.condText)), est) +
        infoRow('plug', 'Ổ điện', esc(tr(SP.LABEL.outlet[inf.outlet] || '—')), est) +
        infoRow('seat', 'Chỗ ngồi', esc(tr(SP.LABEL.seats[inf.seats] || '—')), est) +
        infoRow('volume', 'Độ ồn', esc(tr(SP.LABEL.noise[inf.noise] || '—')), est) +
        infoRow('coin', 'Chi phí', esc(tr(SP.costText(inf.cost))), est) +
        (inf.crowd && inf.crowd[slot]
          ? infoRow('users', 'Thường gặp', tr('{0} vào {1}', crowdL(inf.crowd[slot]), tr(SP.SLOT_LABEL[slot])), false) : '') +
      '</div>' +
      (inf.note ? '<p class="desc sm">' + esc(tr(inf.note)) + '</p>' : '') +
    '</div>';
  }

  function planBHTML(p, os) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const b = SP.planB(p, new Date());
    if (!b) return '';
    const q = b.place, k = kindOf(q), mins = walkMin(b.m);
    return '<div class="block"><div class="block-title">' + tr('Nếu đầy / đóng cửa → Plan B') + '</div>' +
      '<button type="button" class="planb' + (os.open === false ? ' is-hot' : '') + '" data-act="planb" data-id="' + esc(q.id) + '" style="--c:' + k.color + '">' +
        '<span class="pin">' + svg(k.icon) + '</span>' +
        '<span class="planb-main"><b>' + esc(tr(q.name)) + '</b>' +
          '<small>' + tr('{0} · cách đây {1}', esc(tr(k.label)), fmtDist(b.m)) + ' ' + (mins ? tr('(~{0} đi bộ)', mn(mins)) : tr('(ngay cạnh)')) + '</small>' +
          '<small class="muted">' + tr(b.auto ? 'Gợi ý tự động · bấm để mở & chỉ đường' : 'Nhóm đã kiểm tra · bấm để mở & chỉ đường') + '</small>' +
        '</span>' + svg('nav') +
      '</button></div>';
  }

  function crowdHTML(p) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const c = RV.crowdNow(p.id);
    const inf = SP.info(p), slot = SP.slotOf(new Date());
    const typical = inf.crowd && inf.crowd[slot];
    const now = c
      ? '<div class="crowd-now lv-' + c.level + '"><i></i><b>' + crowdL(c.level) + ' · ' +
          (c.minsAgo ? tr('{0} phút trước', c.minsAgo) : tr('vừa xong')) + '</b><span>' + tr('{0} lượt báo trong 60 phút', c.n) + '</span></div>'
      : typical
        ? '<div class="crowd-now lv-' + typical + '"><i></i><b>' + crowdL(typical) + ' · ' + tr('theo khảo sát') + '</b><span>' + tr('Thường gặp vào {0} (chưa có báo cáo trong 60 phút)', tr(SP.SLOT_LABEL[slot])) + '</span></div>'
        : '<div class="crowd-now"><i></i><b>' + tr('Chưa ai báo') + '</b><span>' + tr('trong 60 phút qua') + '</span></div>';
    const can = RV.canCrowd(p.id);
    const ask = can.ok
      ? '<div class="crowd-ask"><span>' + tr('Bạn đang ở đây? Báo nhanh bằng 1 chạm:') + '</span>' +
          [1, 2, 3].map((l) => '<button type="button" class="chip lv-' + l + '" data-act="crowd" data-level="' + l + '">' + crowdL(l) + '</button>').join('') +
        '</div>'
      : '<div class="crowd-ask is-done">' + svg('check') + '<span>' + tr('Cảm ơn! Bạn đã báo “{0}” — báo lại sau {1} phút.', crowdL(can.level), can.waitMin) + '</span></div>';
    return '<div class="block" id="crowd-now"><div class="block-title">' + tr('Mức đông lúc này') + '</div>' + now + ask + '</div>';
  }

  /* ── Đánh giá gộp chung (SQLite của web + đánh giá lấy qua Google Places API) ── */
  const googleState = new Map();

  function combinedReviews(p) {
    const localList = RV.list(p.id);
    const localSum = RV.summary(p.id);
    const st = googleState.get(p.id);
    const gData = st && st.configured && st.data && st.data.found ? st.data : null;

    // Gộp điểm trung bình & tổng lượt đánh giá (web + Google)
    let avg = localSum.avg, count = localSum.count;
    if (gData && typeof gData.rating === 'number' && gData.userRatingCount > 0) {
      const totalN = localSum.count + gData.userRatingCount;
      avg = (localSum.avg * localSum.count + gData.rating * gData.userRatingCount) / totalN;
      count = totalN;
    }

    // Gộp danh sách: đánh giá người dùng web mới nhất → đánh giá lấy về từ API → đánh giá Nhóm khảo sát
    const userRevs = localList.filter((r) => !(r.isSeed || r.author === 'Nhóm khảo sát'));
    const seedRevs = localList.filter((r) => r.isSeed || r.author === 'Nhóm khảo sát');
    const gRevs = (gData && Array.isArray(gData.reviews) ? gData.reviews : []).map((rv, idx) => ({
      id: rv.id || ('g_' + p.id + '_' + idx),
      rating: rv.rating || 5,
      author: rv.author || tr('Người dùng'),
      comment: rv.text || '',
      tags: [],
      crowd: null,
      photo: null,
      relativeTime: rv.relativeTime || '',
      t: rv.publishTime ? Date.parse(rv.publishTime) || 0 : 0,
      fromGoogle: true,
    }));
    return { items: userRevs.concat(gRevs, seedRevs), avg, count, gData, loading: !!(st && st.loading) };
  }

  function reviewsHTML(p) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const comb = combinedReviews(p);
    const all = comb.items;
    const shown = state.showAllReviews ? all : all.slice(0, 6);
    const can = RV.canReview(p.id);
    const isOff = navigator.onLine === false;
    const items = shown.map((r) => {
      const mine = r.mine || (!r.fromGoogle && r.uid && r.uid === RV.uid);
      const isSeed = r.isSeed || r.author === 'Nhóm khảo sát';
      const who = mine
        ? tr('Bạn') + (r.author && r.author !== 'Bạn' ? ' (' + esc(r.author) + ')' : '')
        : isSeed
          ? '<span class="rv-author-seed">' + tr('Nhóm khảo sát') + '</span>'
          : esc(r.author || tr('Ẩn danh'));
      const when = r.fromGoogle ? tr(r.relativeTime || '') : timeAgo(r.t);
      const remotePhoto = r.photo && /^https?:\/\//i.test(r.photo);
      const photoEl = r.photo
        ? (isOff && remotePhoto
            ? '<div class="rv-photo-off">' + svg('wifiOff') + tr('Ảnh đánh giá sẽ tải khi có mạng') + '</div>'
            : '<button type="button" class="rv-photo" data-act="photo" data-src="' + esc(r.photo) + '" aria-label="' + tr('Xem ảnh lớn') + '"><img src="' + esc(r.photo) + '" alt="' + tr('Ảnh đánh giá') + '" loading="lazy" decoding="async"></button>')
        : '';
      const actBtn = r.fromGoogle
        ? ''
        : mine && !isSeed
          ? '<button type="button" class="link rv-flag rv-del" data-act="delete-review" data-id="' + esc(r.id) + '">' + tr('Xóa') + '</button>'
          : '<button type="button" class="link rv-flag" data-act="flag" data-id="' + esc(r.id) + '">' + tr('Báo cáo') + '</button>';
      return '<li class="rv">' +
        '<div class="rv-top">' + starsHTML(r.rating) + '<span class="rv-meta">' + who + (when ? ' · ' + esc(when) : '') + '</span></div>' +
        (r.tags.length || r.crowd ? '<div class="rv-tags">' +
          (r.crowd ? '<span class="crowd-b lv-' + r.crowd + '"><i></i>' + tr('Lúc đó: {0}', crowdL(r.crowd)) + '</span>' : '') +
          r.tags.map((x) => '<span class="tg">' + esc(tr(x)) + '</span>').join('') + '</div>' : '') +
        (r.comment ? '<p class="rv-text">' + esc(isSeed ? tr(r.comment) : r.comment) + '</p>' : '') +
        photoEl + actBtn +
      '</li>';
    }).join('');
    const mode = isOff
      ? '<p class="mode-note">' + svg('wifiOff') + tr('Đang ngoại tuyến — đánh giá mới và ảnh từ máy chủ sẽ tải khi có mạng.') + '</p>'
      : RV.mode === 'api'
        ? '<p class="mode-note">' + svg('shield') + (Auth && Auth.user ? tr('Đánh giá được lưu vào cơ sở dữ liệu riêng · đang đăng nhập: {0}.', '<b>' + esc(Auth.user.displayName) + '</b>') : tr('Đánh giá được lưu vào cơ sở dữ liệu riêng · đăng nhập để gửi đánh giá.')) + '</p>'
        : RV.mode === 'local'
          ? '<p class="mode-note">' + svg('info') + esc(tr(RV.error || 'Bản chạy thử: đánh giá lưu trên máy này.')) + '</p>'
          : '';
    const writeBtn = can.ok
      ? '<button type="button" class="btn btn-ghost btn-sm" data-act="write">' + svg('star') + tr('Viết đánh giá') + '</button>'
      : can.needLogin
        ? '<button type="button" class="btn btn-ghost btn-sm" data-act="write">' + svg('user') + tr('Đăng nhập để đánh giá') + '</button>'
        : '<span class="muted sm">' + tr('Hôm nay bạn đã đánh giá') + '</span>';
    return '<div class="block" id="reviews"><div class="block-title">' + tr('Đánh giá') + '</div>' +
      '<div class="rv-head">' +
        (comb.count
          ? '<div class="rv-score"><b>' + fmtAvg(comb.avg) + '</b>' + starsHTML(comb.avg, true) + '<small>' + tr('{0} đánh giá', comb.count.toLocaleString(I.lang === 'ja' ? 'ja-JP' : 'vi-VN')) + '</small></div>'
          : '<div class="rv-score is-empty">' + tr('Chưa có đánh giá — hãy là người đầu tiên.') + '</div>') +
        writeBtn +
      '</div>' + mode +
      (comb.loading ? '<div class="skeleton" style="width:70%;margin-top:10px"></div>' : '') +
      (items ? '<ul class="rv-list">' + items + '</ul>' : '') +
      (all.length > shown.length ? '<button type="button" class="btn btn-ghost btn-sm more" data-act="more">' + tr('Xem thêm {0} đánh giá', all.length - shown.length) + '</button>' : '') +
    '</div>';
  }

  async function loadGooglePlace(p, forceRefresh) {
    if (!p || p.id === '__here' || p.id === 'my-dorm') return;
    if (!forceRefresh && googleState.has(p.id) && !googleState.get(p.id).loading) return;
    googleState.set(p.id, { loading: true });
    const res = await RV.getGooglePlace(p, forceRefresh);
    googleState.set(p.id, res || { configured: false });
    if (state.selected === p.id) {
      const box = $('#reviews', els.viewDetail);
      if (box) box.outerHTML = reviewsHTML(p);
    }
  }

  function detailHTML(r) {
    const p = r.p, k = kindOf(p), o = getOrigin(), nx = getNext(), T = state.T;
    const isHere = p.id === '__here';
    const now = new Date();
    const rest = T - r.go - r.back;
    const fits = r.fits && r.walk <= T / 2;
    const backTo = nx ? nx.label : o.short;
    const tags = p.needs.map((n) =>
      '<span class="tag' + (state.needs.has(n) ? ' is-on' : '') + '" style="--c:' + needById[n].color + '">' + svg(needById[n].icon) + esc(tr(needById[n].label)) + '</span>').join('');
    const segW = (v) => 'flex:' + Math.max(v, 0.0001) + ' 1 0';
    const bar = r.walk === 0
      ? '<div class="timebar"><div class="seg seg-rest" style="flex:1"><b>' + mn(T) + '</b>' + tr('nghỉ tại chỗ') + '</div></div>'
      : '<div class="timebar">' +
          '<div class="seg seg-walk" style="' + segW(r.go) + '"><b>' + mn(r.go) + '</b>' + tr('đi') + '</div>' +
          '<div class="seg seg-rest' + (fits ? '' : ' is-bad') + '" style="' + segW(Math.max(rest, 0)) + '"><b>' + mn(Math.max(rest, 0)) + '</b>' + tr('nghỉ') + '</div>' +
          (r.back ? '<div class="seg seg-walk" style="' + segW(r.back) + '"><b>' + mn(r.back) + '</b>' + tr(nx ? 'về lớp' : 'về') + '</div>' : '') +
        '</div>';
    const timeline = r.walk === 0 ? '' :
      '<dl class="timeline">' +
        '<dt>' + fmtClock(now) + '</dt><dd>' + tr('Rời {0}', esc(o.short)) + '</dd>' +
        '<dt>' + fmtClock(addMin(now, r.go)) + '</dt><dd>' + tr('Tới {0}', esc(tr(p.short || p.name))) + '</dd>' +
        (r.back ? '<dt>' + fmtClock(addMin(now, T - r.back)) + '</dt><dd>' + tr(nx ? 'Rời đi để kịp vào lớp' : 'Rời đi để kịp quay lại') + '</dd>' : '') +
        '<dt>' + fmtClock(addMin(now, T)) + '</dt><dd>' + tr(nx ? 'Vào lớp {0} (hết {1})' : 'Về lại {0} (hết {1})', esc(backTo), mn(T)) + '</dd>' +
      '</dl>';
    const warn = fits ? '' :
      '<div class="note is-warn block"><i>' + svg('warn') + '</i><div>' + tr(!r.fits && r.walk <= T / 2
        ? 'Với {0} phút rảnh, nơi này không đảm bảo nghỉ ≥ ½ thời gian (đi + về {1}, hoặc không hợp với thời gian ngắn).'
        : 'Với {0} phút rảnh, nơi này không đảm bảo nghỉ ≥ ½ thời gian (đi + về {1}).', T, mn(r.walk)) + '</div></div>';
    const closed = r.os.open === false
      ? '<div class="note is-warn block"><i>' + svg('clock') + '</i><div>' + tr('{0}. Xem Plan B bên dưới.', esc(tr(r.os.text))) + '</div></div>' : '';
    return '' +
      '<div class="detail-top">' +
        '<button type="button" class="back" data-act="back">' + svg('back') + tr('Danh sách') + '</button>' +
      '</div>' +
      '<div class="hero" style="--c:' + k.color + '">' +
        '<span class="pin">' + svg(k.icon) + '</span>' +
        '<div><h3>' + esc(tr(p.name)) + '</h3><p>' + (r.m && !isHere ? tr('{0} · đi bộ {1} ({2})', esc(tr(k.label)), fmtDist(r.m), (r.realWalk ? '' : '≈ ') + mn(r.go)) : esc(tr(k.label))) + '</p></div>' +
      '</div>' +
      '<div class="tags">' + ratingBadge(p) + tags + '</div>' +
      closed + warn +
      crowdHTML(p) +
      '<div class="block"><div class="block-title">' + tr('Thời gian {0} phút của bạn', T) + '</div>' + bar + timeline + '</div>' +
      '<div class="block"><div class="block-title">' + tr('Giới thiệu') + '</div><p class="desc">' + esc(tr(p.desc || '')) + '</p></div>' +
      (p.tip ? '<div class="note block"><i>' + svg('bulb') + '</i><div>' + esc(tr(p.tip)) + '</div></div>' : '') +
      infoHTML(p, r.inf, r.os) +
      planBHTML(p, r.os) +
      '<div id="routeBox"></div>' +
      reviewsHTML(p) +
      (isHere && r.walk === 0 ? '' :
        '<div class="actions">' +
          '<button type="button" class="btn btn-primary" data-act="route">' + svg('nav') + tr('Chỉ đường') + '</button>' +
          '<button type="button" class="btn btn-ghost" data-act="focus" aria-label="' + tr('Xem trên bản đồ') + '" title="' + tr('Xem trên bản đồ') + '">' + svg('pin') + '</button>' +
        '</div>');
  }

  function renderDetail(r, keepScroll) {
    const top = els.scroll.scrollTop;
    const open = $$('details[open]', els.viewDetail).map((d) => d.dataset.k);
    els.viewDetail.innerHTML = detailHTML(r);
    if (state.route && state.route.id === r.p.id) renderRouteBox();
    open.forEach((k) => { const d = $('details[data-k="' + k + '"]', els.viewDetail); if (d) d.open = true; });
    els.scroll.scrollTop = keepScroll ? top : 0;
  }

  function openDetail(id, opts) {
    opts = opts || {};
    const r = rowFor(id);
    if (!r) return;
    if (state.route && state.route.id !== id) clearRoute();
    if (picking) stopPick();
    if (state.selected !== id) state.showAllReviews = false;
    state.selected = id;
    // Chỉ bật onSnapshot cho địa điểm đang mở chi tiết (Task B8)
    if (id !== '__here' && id !== 'my-dorm') {
      RV.watchPlace(id);
      loadGooglePlace(r.p, false);
    }
    els.viewSearch.hidden = true;
    els.viewDetail.hidden = false;
    renderDetail(r, false);
    updateMarkerActive();
    $$('.card', els.list).forEach((c) => c.classList.toggle('is-active', c.dataset.id === id));
    revealMarker(id);
    if (isMobile()) {
      if (panelMin) restorePanel();
      if (sheet.state === 'peek') setSheet('half');
    } else if (panelMin) restorePanel();
    if (opts.fly !== false) panToVisible([r.p.lat, r.p.lng], Math.max(map.getZoom(), 17));
    const name = r.p.short || r.p.name;
    rb(rbEl(els.viewDetail, name), rbEl(mkEl(id), name));
  }

  function closeDetail() {
    state.selected = null;
    RV.unwatchPlace();   // Hủy listener real-time ngay khi đóng hộp chi tiết (Task B8)
    els.viewDetail.hidden = true;
    els.viewDetail.innerHTML = '';
    els.viewSearch.hidden = false;
    updateMarkerActive();
    $$('.card.is-active', els.list).forEach((c) => c.classList.remove('is-active'));
    rb(rbEl(els.fTime), rbEl(els.fNeeds), rbEl(els.fWhere), rbEl(els.fResults));
  }

  /* ── Chỉ đường đi bộ ─────────────────────────────────
   * Trong khuôn viên trường: đồ thị đường đi bộ nội bộ (Dijkstra), khớp 100% với khoảng cách & thời gian trong danh sách.
   * Ngoài khuôn viên: gọi /api/walk-route (Google Directions mode=walking nếu có key, hoặc OSRM foot) → lưu vào walkCache. */
  async function backendWalkRoute(a, b) {
    if (!Auth || Auth.mode !== 'api') throw new Error('no backend');
    const qs = new URLSearchParams({ fromLat: a.lat, fromLng: a.lng, toLat: b.lat, toLng: b.lng });
    const res = await fetch('/api/walk-route?' + qs.toString(), { credentials: 'same-origin' });
    const j = await res.json();
    if (!res.ok || !j.coords || !j.coords.length) throw new Error(j.error || 'no route');
    return { coords: j.coords, walkCoords: j.coords, meters: j.meters, effMeters: j.meters, durationSec: j.durationSec, coveredMeters: 0, src: j.src || 'osrm', steps: j.steps || [] };
  }
  async function osrm(a, b) {
    const url = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/' +
      a.lng + ',' + a.lat + ';' + b.lng + ',' + b.lat + '?overview=full&geometries=geojson';
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      const j = await res.json();
      if (j.code !== 'Ok' || !j.routes || !j.routes.length) throw new Error('no route');
      const rt = j.routes[0];
      const walkCoords = rt.geometry.coordinates.map((c) => [c[1], c[0]]);
      const accessStart = distM(a, { lat: walkCoords[0][0], lng: walkCoords[0][1] }) > 6 ? [[a.lat, a.lng], walkCoords[0]] : null;
      const lastPt = walkCoords[walkCoords.length - 1];
      const accessEnd = distM(b, { lat: lastPt[0], lng: lastPt[1] }) > 6 ? [lastPt, [b.lat, b.lng]] : null;
      const coords = (accessStart ? [accessStart[0]] : []).concat(walkCoords, accessEnd ? [accessEnd[1]] : []);
      return { coords, walkCoords, accessStart, accessEnd, meters: rt.distance, effMeters: rt.distance, coveredMeters: 0, src: 'osrm', steps: [] };
    } finally { clearTimeout(to); }
  }
  async function leg(a, b) {
    if (distM(a, b) < 25) {
      const m = distM(a, b);
      return { coords: [[a.lat, a.lng], [b.lat, b.lng]], walkCoords: [[a.lat, a.lng], [b.lat, b.lng]], meters: m, effMeters: m, coveredMeters: 0, src: 'campus', steps: [] };
    }
    if (Router.inArea(a) && Router.inArea(b)) {
      try {
        await Router.ready();
        const r = Router.route(a, b);
        if (r) {
          return {
            coords: r.coords, walkCoords: r.walkCoords, accessStart: r.accessStart, accessEnd: r.accessEnd,
            meters: r.meters, effMeters: r.effMeters, coveredMeters: r.coveredMeters || 0,
            src: 'campus', steps: Router.steps(r, landmarks),
          };
        }
      } catch (e) { /* thử tuyến ngoài */ }
    }
    try {
      const rt = await backendWalkRoute(a, b);
      walkCache.ext.set(llKey(a) + '->' + llKey(b), { meters: rt.meters, effMeters: rt.effMeters || rt.meters });
      return rt;
    } catch { /* thử OSRM trực tiếp */ }
    try {
      const rt = await osrm(a, b);
      walkCache.ext.set(llKey(a) + '->' + llKey(b), { meters: rt.meters, effMeters: rt.meters });
      return rt;
    } catch (e) {
      // Lỗi mạng với điểm ngoài trường: dùng đường nội bộ ra biên + đường thẳng (Task A4)
      if (Router.inArea(a) !== Router.inArea(b)) {
        try {
          await Router.ready();
          const h = Router.routeHybrid(a, b, D.walk.detour);
          if (h) return { coords: h.coords, walkCoords: h.coords, meters: h.meters, effMeters: h.meters, coveredMeters: h.coveredMeters || 0, src: 'hybrid', steps: Router.steps(h, landmarks) };
        } catch (err) { /* fallback đường thẳng */ }
      }
      const m = distM(a, b) * D.walk.detour;
      return { coords: [[a.lat, a.lng], [b.lat, b.lng]], walkCoords: [[a.lat, a.lng], [b.lat, b.lng]], meters: m, effMeters: m, coveredMeters: 0, src: 'approx', steps: [] };
    }
  }

  let routeReq = 0;
  async function showRoute(id) {
    const r = rowFor(id);
    if (!r) return;
    const o = getOrigin(), nx = getNext(), p = r.p;
    const my = ++routeReq;
    state.route = { id, loading: true };
    renderRouteBox();
    const btn = $('[data-act="route"]', els.viewDetail);
    if (btn) btn.disabled = true;

    const legs = [await leg(o, p)];
    if (nx && p.id !== '__here' && distM(p, nx) >= 25) legs.push(await leg(p, nx));
    if (my !== routeReq) return;
    // Dùng cùng công thức Router.walkMin như danh sách để thời gian đi bộ khớp 100%
    legs.forEach((l) => {
      l.mins = l.durationSec && l.src === 'google'
        ? Math.max(1, Math.round(l.durationSec / 60))
        : Router.walkMin(l.meters, l.effMeters || l.meters, D.walk.speed);
    });

    routeLayer.clearLayers();
    const base = { pane: 'routePane', interactive: false, lineCap: 'round', lineJoin: 'round' };
    legs.forEach((l, i) => {
      const approx = l.src === 'approx';
      const mainLine = l.walkCoords && l.walkCoords.length >= 2 ? l.walkCoords : l.coords;
      L.polyline(mainLine, Object.assign({ className: 'route-casing', weight: 10, opacity: 1 }, base)).addTo(routeLayer);
      L.polyline(mainLine, Object.assign({ className: i ? 'route-line2' : 'route-line', weight: 5.5, opacity: 1, dashArray: approx || i ? '8 10' : null }, base)).addTo(routeLayer);
      if (!approx && !i) L.polyline(mainLine, Object.assign({ className: 'route-flow', weight: 3, opacity: 1, dashArray: '0.1 14' }, base)).addTo(routeLayer);
      // Vẽ đoạn nối từ tâm tòa nhà ra lối đi bộ bằng nét chấm mảnh (tránh cảm giác đường cắt xuyên tường)
      if (l.accessStart) L.polyline(l.accessStart, Object.assign({ className: 'route-access', weight: 3, dashArray: '2 6', opacity: 0.75 }, base)).addTo(routeLayer);
      if (l.accessEnd) L.polyline(l.accessEnd, Object.assign({ className: 'route-access', weight: 3, dashArray: '2 6', opacity: 0.75 }, base)).addTo(routeLayer);
    });

    const go = legs[0].mins;
    const back = legs[1] ? legs[1].mins : (p.id === '__here' ? 0 : go);
    state.route = { id, legs, go, back, name: p.short || p.name, toNext: !!legs[1], dest: { lat: p.lat, lng: p.lng } };
    // Nếu vừa lấy tuyến đi bộ thật cho điểm ngoài trường, cập nhật lại danh sách & chi tiết cho khớp hoàn toàn
    if (legs.some((l) => l.src === 'google' || l.src === 'osrm')) {
      compute();
      renderList();
      if (state.selected === id) { const nr = rowFor(id); if (nr) renderDetail(nr, true); }
    } else {
      renderRouteBox();
    }
    if (btn) btn.disabled = false;

    renderRouteChip();
    els.routeChip.hidden = false;
    if (isMobile()) setSheet('peek');
    const all = legs.reduce((a, l) => a.concat(l.coords), []);
    setTimeout(() => fitVisible(L.latLngBounds(all), 18), isMobile() ? 120 : 0);
    rb(rbEl($('#routeBox', els.viewDetail), 'Tuyến đường'), rbEl(els.routeChip, state.route.name), rbMap('Tuyến đi bộ'));
    watchArrival();
  }

  function renderRouteChip() {
    const R = state.route;
    if (!R || R.loading) return;
    els.routeChipMain.innerHTML = svg('route') + '<span><b>' + esc(tr(R.name)) + '</b> · ' + fmtDist(R.legs[0].meters) + ' · ' + tr('{0} đi bộ', mn(R.go)) + '</span>';
  }

  const SRC_LABEL = {
    campus: 'Đường đi bộ nội bộ trong trường',
    google: 'Tuyến đi bộ Google Maps',
    osrm: 'Tuyến đi bộ thực tế (OSM)',
    hybrid: 'Đường nội bộ + đường thẳng (đang ngoại tuyến)',
    approx: 'Ước tính (không tải được tuyến đường)',
  };
  function stepsHTML(l, k, title, defaultOpen) {
    if (!l.steps || !l.steps.length) return '';
    return '<details class="steps" data-k="' + k + '"' + (defaultOpen ? ' open' : '') + '><summary>' + tr('{0} ({1} bước)', tr(title), l.steps.length) + '</summary><ol>' +
      l.steps.map((s) => '<li>' + esc(tr(s.text)) +
        (s.covered ? ' <span class="cov-tag">' + tr('có mái che') + '</span>' : '') +
        (s.near ? ' <small>' + tr('· gần {0}', esc(tr(s.near))) + '</small>' : '') + '</li>').join('') +
      '<li>' + tr('Tới nơi') + '</li></ol></details>';
  }
  function renderRouteBox() {
    const box = $('#routeBox', els.viewDetail);
    if (!box) return;
    const R = state.route;
    if (!R || (state.selected && R.id !== state.selected)) { box.innerHTML = ''; return; }
    if (R.loading) {
      box.innerHTML = '<div class="route-box"><h4>' + svg('route') + tr('Đang tìm đường đi bộ…') + '</h4><div class="skeleton" style="width:60%;margin-top:8px"></div></div>';
      return;
    }
    const T = state.T, total = R.go + R.back, rest = T - total, ok = total <= T / 2;
    const l0 = R.legs[0], l1 = R.legs[1];
    const nx = getNext();
    const covM = Math.round((l0.coveredMeters || 0) + (l1 ? l1.coveredMeters || 0 : 0));
    box.innerHTML =
      '<div class="route-box">' +
        '<h4>' + svg('route') + tr(SRC_LABEL[l0.src]) + '</h4>' +
        '<div class="route-big">' + tr('Tổng {0} phút đi bộ', total) + ' <small>' + tr('· chặng đi {0} ({1})', fmtDist(l0.meters), mn(R.go)) + '</small></div>' +
        (l1 ? '<div class="route-leg">' + svg('flag') + tr('Chặng về lớp {0}: {1} · {2} phút', esc(nx ? nx.label : ''), fmtDist(l1.meters), R.back) + '</div>' : '') +
        (covM >= 20 ? '<div class="route-leg">' + svg('shield') + tr('Có ~{0} đoạn đi dưới mái che', fmtDist(covM)) + '</div>' : '') +
        stepsHTML(l0, 'go', 'Các bước đi chính', true) +
        (l1 ? stepsHTML(l1, 'back', 'Đường tới lớp tiếp theo', false) : '') +
        '<div class="note ' + (ok ? 'is-ok' : 'is-warn') + '"><i>' + svg(ok ? 'check' : 'warn') + '</i><div>' +
          (ok ? tr('Đi + về {0} — bạn vẫn nghỉ được {1} (≥ ½ thời gian).', mn(total), mn(rest))
              : tr('Theo tuyến thực tế, đi + về mất {0} — chỉ còn nghỉ {1} (< ½ thời gian). Cân nhắc chọn nơi gần hơn.', mn(total), mn(Math.max(rest, 0)))) +
        '</div></div>' +
        '<div style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" data-act="clear-route">' + svg('x') + tr('Xóa chỉ đường') + '</button></div>' +
      '</div>';
  }

  function clearRoute() {
    routeReq++;
    routeLayer.clearLayers();
    state.route = null;
    els.routeChip.hidden = true;
    stopWatch();
    const box = $('#routeBox', els.viewDetail);
    if (box) box.innerHTML = '';
    const btn = $('[data-act="route"]', els.viewDetail);
    if (btn) btn.disabled = false;
  }

  /* ── Tới nơi rồi thì hỏi mức đông (chỉ khi đang dùng GPS) ── */
  let watchId = null;
  const asked = new Set();
  function stopWatch() {
    if (watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  function watchArrival() {
    stopWatch();
    const R = state.route;
    if (!R || !state.gps || !navigator.geolocation || R.id === '__here' || R.id === 'my-dorm' || asked.has(R.id)) return;
    watchId = navigator.geolocation.watchPosition((pos) => {
      const cur = state.route;
      if (!cur || cur.id !== R.id) return stopWatch();
      if (distM({ lat: pos.coords.latitude, lng: pos.coords.longitude }, cur.dest) < 50) {
        stopWatch();
        asked.add(R.id);
        if (RV.canCrowd(R.id).ok) showAsk(R.id);
      }
    }, () => stopWatch(), { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }
  function showAsk(id) {
    const p = placeById.get(id);
    if (!p) return;
    els.ask.innerHTML =
      '<div class="ask-txt"><b>' + tr('Bạn đã tới {0}?', esc(tr(p.short || p.name))) + '</b><span>' + tr('Chỗ này giờ đông không?') + '</span></div>' +
      '<div class="ask-btns">' + [1, 2, 3].map((l) => '<button type="button" class="chip lv-' + l + '" data-level="' + l + '">' + crowdL(l) + '</button>').join('') +
      '<button type="button" class="ask-x" data-level="0" aria-label="' + tr('Đóng') + '">' + svg('x') + '</button></div>';
    els.ask.dataset.id = id;
    els.ask.hidden = false;
  }
  els.ask.addEventListener('click', (e) => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    const lv = Number(b.dataset.level), id = els.ask.dataset.id;
    els.ask.hidden = true;
    if (lv) sendCrowd(id, lv);
  });

  async function sendCrowd(id, level) {
    try {
      await RV.reportCrowd(id, level);
      toast(tr('Cảm ơn bạn! Đã báo “{0}” cho mọi người.', crowdL(level)));
    } catch (e) { toast(e.message, 4000); }
  }

  /* ── Hộp nổi: viết đánh giá / xem ảnh ──────────────── */
  let modalOnClose = null;
  function openModal(html, cls, onClose) {
    els.modalCard.className = 'modal-card ' + (cls || '');
    els.modalCard.innerHTML = html;
    els.modal.hidden = false;
    modalOnClose = onClose || null;
    document.documentElement.classList.add('has-modal');
    const f = $('[autofocus]', els.modalCard) || $('button, input, textarea', els.modalCard);
    if (f && !isMobile()) setTimeout(() => f.focus(), 30);
  }
  function closeModal() {
    if (els.modal.hidden) return;
    els.modal.hidden = true;
    els.modalCard.innerHTML = '';
    document.documentElement.classList.remove('has-modal');
    if (modalOnClose) { const f = modalOnClose; modalOnClose = null; f(); }
  }
  els.modal.addEventListener('click', (e) => { if (e.target.closest('[data-act="close"]')) closeModal(); });

  function openPhoto(src) {
    openModal('<img class="lightbox-img" src="' + esc(src) + '" alt="' + tr('Ảnh đánh giá') + '">' +
      '<button type="button" class="lightbox-x" data-act="close" aria-label="' + tr('Đóng') + '">' + svg('x') + '</button>', 'is-photo');
  }

  function syncAuthBtn() {
    if (!els.btnAuth || !Auth) return;
    const u = Auth.user;
    if (u) {
      els.btnAuth.classList.add('is-in');
      els.btnAuth.innerHTML = '<span class="auth-av">' + esc(Auth.initials(u.displayName)) + '</span><span>' + esc(u.displayName) + '</span>';
      els.btnAuth.title = tr('Tài khoản: {0} ({1})', u.displayName, u.email);
    } else {
      els.btnAuth.classList.remove('is-in');
      els.btnAuth.innerHTML = svg('user') + '<span>' + tr('Đăng nhập') + '</span>';
      els.btnAuth.title = tr('Đăng nhập / Đăng ký để gửi đánh giá');
    }
  }

  function openAuthModal(tab, onSuccess) {
    if (!Auth) return;
    if (Auth.user && !onSuccess) {
      const u = Auth.user;
      openModal(
        '<div class="rv-form auth-profile">' +
          '<div class="rv-form-head"><h3>' + tr('Tài khoản của bạn') + '</h3>' +
            '<button type="button" class="icon-btn ghost" data-act="close" aria-label="' + tr('Đóng') + '">' + svg('x') + '</button></div>' +
          '<div class="auth-card">' +
            '<span class="auth-av is-lg">' + esc(Auth.initials(u.displayName)) + '</span>' +
            '<div><b>' + esc(u.displayName) + '</b><small>' + esc(u.email) + '</small>' +
            '<span class="auth-db-tag">' + tr(Auth.mode === 'api' ? 'Đã lưu trong SQLite riêng' : 'Tài khoản chạy thử trên máy') + '</span></div>' +
          '</div>' +
          '<div class="form-actions">' +
            '<button type="button" class="btn btn-ghost" data-act="close">' + tr('Đóng') + '</button>' +
            '<button type="button" class="btn btn-primary" id="btnLogout">' + svg('logout') + tr('Đăng xuất') + '</button>' +
          '</div>' +
        '</div>', 'is-form');
      $('#btnLogout', els.modalCard).addEventListener('click', async () => {
        await Auth.logout();
        closeModal();
        toast('Đã đăng xuất.');
      });
      return;
    }

    let mode = tab === 'register' ? 'register' : 'login';
    const renderForm = () => {
      openModal(
        '<form class="rv-form auth-form" novalidate>' +
          '<div class="rv-form-head"><h3>' + tr(mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản') + '</h3>' +
            '<button type="button" class="icon-btn ghost" data-act="close" aria-label="' + tr('Đóng') + '">' + svg('x') + '</button></div>' +
          (onSuccess ? '<p class="mode-note" style="margin:0 0 10px">' + svg('info') + tr('Đăng nhập để gửi đánh giá và lưu vào cơ sở dữ liệu riêng.') + '</p>' : '') +
          '<div class="auth-tabs" role="tablist">' +
            '<button type="button" role="tab" class="auth-tab' + (mode === 'login' ? ' is-on' : '') + '" data-tab="login">' + tr('Đăng nhập') + '</button>' +
            '<button type="button" role="tab" class="auth-tab' + (mode === 'register' ? ' is-on' : '') + '" data-tab="register">' + tr('Đăng ký') + '</button>' +
          '</div>' +
          (mode === 'register'
            ? '<label class="form-label" for="authName">' + tr('Tên hiển thị') + '</label>' +
              '<input id="authName" class="inp" type="text" maxlength="40" autocomplete="name" placeholder="' + tr('Vd: Nguyễn Văn A') + '" required>' : '') +
          '<label class="form-label" for="authEmail">Email</label>' +
          '<input id="authEmail" class="inp" type="email" autocomplete="email" placeholder="tenban@sis.hust.edu.vn" required>' +
          '<label class="form-label" for="authPass">' + tr('Mật khẩu') + '</label>' +
          '<input id="authPass" class="inp" type="password" minlength="6" autocomplete="' + (mode === 'login' ? 'current-password' : 'new-password') + '" placeholder="' + tr('Tối thiểu 6 ký tự') + '" required>' +
          '<p class="form-err" hidden></p>' +
          '<div class="form-actions">' +
            '<button type="button" class="btn btn-ghost" data-act="close">' + tr('Hủy') + '</button>' +
            '<button type="submit" class="btn btn-primary">' + tr(mode === 'login' ? 'Đăng nhập' : 'Đăng ký') + '</button>' +
          '</div>' +
          '<p class="form-foot">' + tr(Auth.mode === 'api' ? 'Tài khoản & đánh giá được lưu bảo mật trong cơ sở dữ liệu SQLite riêng.' : 'Đang mở web tĩnh: tài khoản tạm lưu trên trình duyệt (chạy `node server.js` để dùng SQLite riêng).') + '</p>' +
        '</form>', 'is-form');

      const form = $('.auth-form', els.modalCard);
      const err = $('.form-err', form);
      const submit = $('[type="submit"]', form);
      $$('.auth-tab', form).forEach((b) => b.addEventListener('click', () => { mode = b.dataset.tab; renderForm(); }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        err.hidden = true;
        const email = $('#authEmail', form).value.trim();
        const pass = $('#authPass', form).value;
        const name = mode === 'register' ? $('#authName', form).value.trim() : '';
        submit.disabled = true;
        submit.textContent = tr(mode === 'login' ? 'Đang đăng nhập…' : 'Đang tạo…');
        try {
          const u = mode === 'login' ? await Auth.login(email, pass) : await Auth.register(name, email, pass);
          closeModal();
          toast(tr('Xin chào, {0}!', u.displayName));
          if (onSuccess) onSuccess(u);
        } catch (ex) {
          err.textContent = tr(ex.message || 'Không thực hiện được.');
          err.hidden = false;
          submit.disabled = false;
          submit.textContent = tr(mode === 'login' ? 'Đăng nhập' : 'Đăng ký');
        }
      });
    };
    renderForm();
  }

  function openReviewForm(placeId) {
    const p = placeById.get(placeId);
    if (!p) return;
    const can = RV.canReview(placeId);
    if (!can.ok) {
      if (can.needLogin) {
        openAuthModal('login', () => openReviewForm(placeId));
        return;
      }
      toast(can.reason, 4000);
      return;
    }
    const f = { rating: 0, tags: new Set(), crowd: null, file: null, url: null, busy: false };
    openModal(
      '<form class="rv-form" novalidate>' +
        '<div class="rv-form-head"><h3>' + tr('Đánh giá {0}', esc(tr(p.short || p.name))) + '</h3>' +
          '<button type="button" class="icon-btn ghost" data-act="close" aria-label="' + tr('Đóng') + '">' + svg('x') + '</button></div>' +
        '<div class="star-pick" role="radiogroup" aria-label="' + tr('Số sao') + '">' +
          [1, 2, 3, 4, 5].map((i) => '<button type="button" role="radio" aria-checked="false" data-star="' + i + '" aria-label="' + tr('{0} sao', i) + '">★</button>').join('') +
          '<span class="star-txt">' + tr('Chạm để chấm điểm') + '</span></div>' +
        '<div class="form-label">' + tr('Lúc này ở đây thế nào?') + '</div>' +
        '<div class="chips" data-group="crowd">' + [1, 2, 3].map((l) => '<button type="button" class="chip lv-' + l + '" data-crowd="' + l + '">' + crowdL(l) + '</button>').join('') + '</div>' +
        '<div class="form-label">' + tr('Điểm nổi bật') + '</div>' +
        '<div class="chips" data-group="tags">' + RV.TAGS.map((x) => '<button type="button" class="chip" data-tag="' + esc(x) + '">' + esc(tr(x)) + '</button>').join('') + '</div>' +
        '<div class="form-label">' + tr('Nhận xét') + ' <small>' + tr('(không bắt buộc)') + '</small></div>' +
        '<textarea class="ta" maxlength="' + RV.MAX_COMMENT + '" rows="3" placeholder="' + tr('Chỗ ngồi, ổ điện, giá, có hợp để chợp mắt không…') + '"></textarea>' +
        '<div class="ta-count"><span>0</span>/' + RV.MAX_COMMENT + '</div>' +
        '<div class="photo-pick">' +
          '<label class="btn btn-ghost btn-sm">' + svg('camera') + '<span>' + tr('Chụp ảnh') + '</span><input type="file" accept="image/*" capture="environment" data-pick="cam" hidden></label>' +
          '<label class="btn btn-ghost btn-sm">' + svg('camera') + '<span>' + tr('Chọn ảnh') + '</span><input type="file" accept="image/*" data-pick="gal" hidden></label>' +
          '<div class="photo-prev" hidden><img alt="' + tr('Ảnh xem trước') + '"><span class="photo-meta"></span><button type="button" class="photo-x" aria-label="' + tr('Bỏ ảnh') + '">' + svg('x') + '</button></div>' +
        '</div>' +
        '<div class="progress" hidden><span></span></div>' +
        '<p class="form-err" hidden></p>' +
        '<div class="form-actions">' +
          '<button type="button" class="btn btn-ghost" data-act="close">' + tr('Hủy') + '</button>' +
          '<button type="submit" class="btn btn-primary" disabled>' + tr('Đăng') + '</button>' +
        '</div>' +
        '<p class="form-foot">' + (Auth && Auth.user ? tr('Đăng với tên {0}.', '<b>' + esc(Auth.user.displayName) + '</b>') : tr('Đăng ẩn danh.')) + ' ' +
          tr(RV.mode === 'api' ? 'Lưu trực tiếp vào cơ sở dữ liệu SQLite riêng.' : RV.mode === 'local' ? 'Bản chạy thử: đánh giá chỉ lưu trên máy này.' : 'Mọi người sẽ thấy đánh giá này.') + '</p>' +
      '</form>', 'is-form', () => { if (f.url) URL.revokeObjectURL(f.url); });

    const form = $('.rv-form', els.modalCard);
    const submit = $('[type="submit"]', form), err = $('.form-err', form);
    const ta = $('.ta', form), cnt = $('.ta-count span', form);
    const prog = $('.progress', form), bar = $('.progress span', form);
    const prev = $('.photo-prev', form), img = $('img', prev), meta = $('.photo-meta', prev), inputs = $$('input[type="file"]', form);
    const STAR_TXT = ['', 'Tệ', 'Chưa ổn', 'Tạm được', 'Tốt', 'Rất tốt'];
    const showErr = (m) => { err.textContent = tr(m || ''); err.hidden = !m; };
    const sync = () => {
      $$('[data-star]', form).forEach((b) => {
        const on = Number(b.dataset.star) <= f.rating;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(Number(b.dataset.star) === f.rating));
      });
      $('.star-txt', form).textContent = tr(f.rating ? STAR_TXT[f.rating] : 'Chạm để chấm điểm');
      $$('[data-crowd]', form).forEach((b) => b.classList.toggle('is-on', Number(b.dataset.crowd) === f.crowd));
      $$('[data-tag]', form).forEach((b) => b.classList.toggle('is-on', f.tags.has(b.dataset.tag)));
      submit.disabled = !f.rating || f.busy;
    };
    form.addEventListener('click', (e) => {
      const s = e.target.closest('[data-star]'), c = e.target.closest('[data-crowd]'), t = e.target.closest('[data-tag]');
      if (s) f.rating = Number(s.dataset.star);
      else if (c) f.crowd = f.crowd === Number(c.dataset.crowd) ? null : Number(c.dataset.crowd);
      else if (t) { if (f.tags.has(t.dataset.tag)) f.tags.delete(t.dataset.tag); else if (f.tags.size < 6) f.tags.add(t.dataset.tag); }
      else if (e.target.closest('.photo-x')) { f.file = null; if (f.url) URL.revokeObjectURL(f.url); f.url = null; prev.hidden = true; meta.textContent = ''; inputs.forEach((inp) => { inp.value = ''; }); }
      else return;
      showErr('');
      sync();
    });
    ta.addEventListener('input', () => { cnt.textContent = ta.value.length; });
    inputs.forEach((input) => input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) { showErr('Hãy chọn một tệp ảnh.'); return; }
      if (file.size > 25 * 1024 * 1024) { showErr('Ảnh quá lớn (trên 25 MB).'); return; }
      f.file = file;
      if (f.url) URL.revokeObjectURL(f.url);
      f.url = URL.createObjectURL(file);
      img.src = f.url;
      meta.textContent = tr('Đang nén…');
      prev.hidden = false;
      showErr('');
      try {
        const small = await RV.compressImage(file, 1280, 0.7);
        if (f.file === file) meta.textContent = Math.max(1, Math.round(small.size / 1024)) + ' KB';
      } catch (e) {
        if (f.file === file) meta.textContent = '';
      }
    }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!f.rating) { showErr('Hãy chọn số sao.'); return; }
      f.busy = true; sync();
      $$('button, textarea, input', form).forEach((x) => { if (!x.matches('[data-act="close"]')) x.disabled = true; });
      prog.hidden = !f.file;
      bar.style.width = '5%';
      submit.textContent = tr('Đang đăng…');
      try {
        await RV.addReview({ placeId, rating: f.rating, tags: Array.from(f.tags), comment: ta.value, crowd: f.crowd, photo: f.file },
          (x) => { bar.style.width = Math.round(x * 100) + '%'; });
        closeModal();
        toast('Đã đăng');
        const blk = $('#reviews', els.viewDetail);
        if (blk) blk.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (ex) {
        f.busy = false;
        $$('button, textarea, input', form).forEach((x) => { x.disabled = false; });
        submit.textContent = tr('Đăng');
        prog.hidden = true;
        showErr(ex.message || 'Không đăng được, thử lại nhé.');
        sync();
      }
    });
    sync();
  }

  /* ── Bottom sheet & thu gọn ────────────────────────── */
  function measurePeek() {
    if (els.viewSearch.hidden || !isMobile()) return;
    const h = els.scroll.offsetTop + els.fNeeds.offsetTop + els.fNeeds.offsetHeight + 4;
    if (h > 100) sheet.peekH = h;
  }
  /* Kéo / đổi nấc bảng trên điện thoại chỉ dùng `translate` (GPU lo), không đổi chiều cao từng khung hình:
   * chiều cao và --sheet-h chỉ đặt 1 lần khi đổi nấc, vì mỗi lần đổi là trình duyệt phải tính lại cả trang. */
  const SHEET_ANIM = { duration: 380, easing: 'cubic-bezier(.2, .8, .2, 1)' };
  const followers = [els.mapCtrl, els.toast, els.ask, $('.leaflet-bottom.leaflet-right', els.map)];   // các phần nằm ngay trên bảng
  let sheetVar = 0, sheetAnims = [];
  const yOf = (px) => '0 ' + px + 'px';
  const visibleSheetH = () => innerHeight - els.panel.getBoundingClientRect().top;
  function stopSheetAnims() {
    sheetAnims.forEach((a) => a.cancel());
    sheetAnims = [];
  }
  function setSheetVar(h) {
    sheetVar = h;
    document.documentElement.style.setProperty('--sheet-h', h + 'px');
  }
  function slide(el, from, to) {
    if (Math.abs(from - to) < 1) return null;
    const a = el.animate([{ translate: yOf(from) }, { translate: yOf(to) }], SHEET_ANIM);
    sheetAnims.push(a);
    return a;
  }
  function applySheet(animate) {
    const ps = els.panel.style;
    if (!isMobile()) {
      stopSheetAnims();
      ps.height = ps.translate = '';
      followers.forEach((el) => { el.style.translate = ''; });
      setSheetVar(0);
      return;
    }
    const h = panelMin ? 0 : sheetHeights()[sheet.state];
    const move = animate && !reduceMotion;
    // vị trí đang thấy trên màn hình (kể cả khi đang kéo hoặc đang trượt dở)
    const from = move ? visibleSheetH() : h;
    const fromF = move ? sheetVar - (parseFloat(getComputedStyle(els.mapCtrl).translate.split(' ')[1]) || 0) : h;
    stopSheetAnims();
    setSheetVar(h);
    followers.forEach((el) => { el.style.translate = ''; slide(el, h - fromF, 0); });
    if (panelMin) return;                // bảng mờ đi tại chỗ (xem .panel.is-min)
    const H = Math.max(h, from);
    ps.height = H + 'px';
    ps.translate = '';
    const a = slide(els.panel, H - from, H - h);
    if (H === h) return;
    if (!a) { ps.height = h + 'px'; return; }
    ps.translate = yOf(H - h);           // giữ đúng chỗ tới khi trượt xong rồi mới thu chiều cao
    a.onfinish = () => { ps.height = h + 'px'; ps.translate = ''; };
  }
  function setSheet(s) {
    sheet.state = s;
    els.panel.dataset.sheet = s;
    if (s === 'peek') els.scroll.scrollTop = 0;
    applySheet(true);
  }
  function minimizePanel() {
    panelMin = true;
    els.panel.classList.add('is-min');
    els.fab.hidden = false;
    applySheet(true);
    rb(rbEl(els.fab, 'Tìm chỗ nghỉ'));
  }
  function restorePanel() {
    panelMin = false;
    els.panel.classList.remove('is-min');
    els.fab.hidden = true;
    if (isMobile() && sheet.state === 'peek' && state.selected) sheet.state = 'half';
    applySheet(true);
    rbWaves(rbPanelWaves());
  }
  function userSetSheet(s) {
    const changed = s !== sheet.state;
    setSheet(s);
    if (changed) rbWaves(rbPanelWaves());
  }

  let drag = null;
  function dragStart(e) {
    if (!isMobile() || e.button > 0) return;
    if (e.target.closest('button:not(.sheet-grip), input, select, a')) return;
    const h = visibleSheetH();
    drag = { y0: e.clientY, y: e.clientY, h0: h, h, t0: performance.now(), moved: false, raf: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
  }
  function dragPaint() {
    drag.raf = 0;
    const max = innerHeight - 40;
    if (!drag.moved) {
      drag.moved = true;
      stopSheetAnims();
      els.panel.classList.add('is-dragging');
      els.panel.style.height = max + 'px';
    }
    els.panel.style.translate = yOf(max - drag.h);
    followers.forEach((el) => { el.style.translate = yOf(sheetVar - drag.h); });
  }
  function dragMove(e) {
    if (!drag) return;
    drag.y = e.clientY;
    const dy = drag.y - drag.y0;
    if (!drag.moved && Math.abs(dy) <= 5) return;
    drag.h = clamp(drag.h0 - dy, 60, innerHeight - 40);
    if (!drag.raf) drag.raf = requestAnimationFrame(dragPaint);     // tối đa 1 lần vẽ mỗi khung hình
  }
  function dragEnd(e) {
    if (!drag) return;
    if (drag.raf) { cancelAnimationFrame(drag.raf); dragPaint(); }
    const d = drag;
    drag = null;
    els.panel.classList.remove('is-dragging');
    const order = ['peek', 'half', 'full'];
    if (!d.moved) { userSetSheet(order[(order.indexOf(sheet.state) + 1) % 3]); return; }
    const dy = (e.type === 'pointercancel' ? d.y : e.clientY) - d.y0;
    const v = dy / Math.max(1, performance.now() - d.t0);
    const H = sheetHeights(), h = d.h0 - dy;
    const hs = order.map((s) => H[s]);
    if (h < H.peek * 0.6) { minimizePanel(); return; }
    let idx = hs.reduce((bi, hv, i) => (Math.abs(hv - h) < Math.abs(hs[bi] - h) ? i : bi), 0);
    if (v < -0.45) { const j = hs.findIndex((hv) => hv > h + 10); idx = j === -1 ? 2 : j; }
    else if (v > 0.45) { let j = -1; hs.forEach((hv, i) => { if (hv < h - 10) j = i; }); if (j === -1) { minimizePanel(); return; } idx = j; }
    userSetSheet(order[idx]);
  }
  [els.grip, els.head].forEach((el) => {
    el.addEventListener('pointerdown', dragStart);
    el.addEventListener('pointermove', dragMove);
    el.addEventListener('pointerup', dragEnd);
    el.addEventListener('pointercancel', dragEnd);
  });
  els.grip.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); userSetSheet(sheet.state === 'full' ? 'peek' : sheet.state === 'peek' ? 'half' : 'full'); }
  });

  /* ── Chọn vị trí trên bản đồ / GPS ─────────────────── */
  let picking = false;
  function startPick() {
    picking = true;
    els.pickBanner.hidden = false;
    els.map.classList.add('is-picking');
    els.btnPick.classList.add('is-on');
    if (isMobile()) setSheet('peek');
    rb(rbEl(els.pickBanner, 'Chọn vị trí'));
  }
  function stopPick() {
    picking = false;
    els.pickBanner.hidden = true;
    els.map.classList.remove('is-picking');
    els.btnPick.classList.remove('is-on');
    rb(rbEl(section(els.btnPick)));
  }
  function nearestNamed(lat, lng) {
    let best = null, bd = 70;
    const cands = D.originGroups.flatMap((g) => g.ids).map((id) => placeById.get(id) || dormById.get(id)).filter(Boolean);
    for (const p of cands) { const d = distM({ lat, lng }, p); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  function setCustomOrigin(lat, lng, src) {
    const far = distM({ lat, lng }, D.center);
    if (far > 3000) {
      toast(tr('Bạn đang cách Bách Khoa {0} — ngoài phạm vi, tạm dùng {1}.', fmtDist(far), getOrigin().short), 4500);
      return false;
    }
    const near = nearestNamed(lat, lng);
    state.custom = { lat, lng, src, near: near ? near.short || near.name : '' };
    state.gps = src === 'gps';
    state.originId = 'custom';
    buildOriginSelect();
    onChange('origin');
    panToVisible([lat, lng], Math.max(map.getZoom(), 17));
    return true;
  }

  function locateOnStart() {
    if (!navigator.geolocation) return;
    toast('Đang xác định vị trí của bạn…', 8000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (setCustomOrigin(pos.coords.latitude, pos.coords.longitude, 'gps')) {
          toast(tr('Đã dùng vị trí hiện tại của bạn ({0}).', customShort()));
        }
      },
      (err) => {
        toast(tr(err.code === 1
          ? 'Chưa được phép truy cập vị trí — đang dùng {0}. Bạn có thể chọn tòa trong danh sách hoặc chạm bản đồ.'
          : 'Không lấy được vị trí — đang dùng {0}. Bạn có thể chọn tòa trong danh sách hoặc chạm bản đồ.', getOrigin().short), 5000);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  function buildOriginSelect() {
    let html = '';
    if (state.custom) html += '<optgroup label="' + tr('Vị trí tùy chọn') + '"><option value="custom">' + esc(customLabel()) + '</option></optgroup>';
    for (const g of D.originGroups) {
      html += '<optgroup label="' + esc(tr(g.label)) + '">' + g.ids.map((id) => {
        const p = placeById.get(id) || dormById.get(id);
        return p ? '<option value="' + esc(id) + '">' + esc(tr(p.name)) + '</option>' : '';
      }).join('') + '</optgroup>';
    }
    els.where.innerHTML = html;
    els.where.value = state.originId;
  }
  // lớp tiếp theo: các tòa học / không gian trong trường (không gồm KTX)
  const NEXT_GROUPS = D.originGroups.filter((g) => !g.ids.some((id) => dormById.has(id)));
  const NEXT_IDS = NEXT_GROUPS.flatMap((g) => g.ids).filter((id) => placeById.has(id));
  function buildNextSelect() {
    els.next.innerHTML = '<option value="">' + tr('Quay lại chỗ cũ') + '</option>' + NEXT_GROUPS.map((g) =>
      '<optgroup label="' + esc(tr(g.label)) + '">' + g.ids.filter((id) => placeById.has(id)).map((id) =>
        '<option value="' + esc(id) + '">' + esc(tr(placeById.get(id).name)) + '</option>').join('') + '</optgroup>').join('');
    els.next.value = state.nextId;
    els.room.value = state.room;
    els.nextHint.textContent = state.nextId
      ? tr('Đã tính cả đường từ chỗ nghỉ tới lớp {0}.', getNext().label)
      : tr('Chọn tòa của tiết sau để tính cả đường về lớp. Hoặc gõ phòng, vd D9-301.');
  }
  /** gõ "D9-301", "D9 301" hoặc "D9301" → tự chọn tòa D9 */
  function detectBuilding(txt) {
    const t = norm(txt).trim();
    let best = '';
    for (const id of NEXT_IDS) {
      const k = norm(id);
      if (!t.startsWith(k) || k.length <= best.length) continue;
      const nextCh = t.charAt(k.length);
      // Hết chuỗi hoặc dấu ngăn (- / khoảng trắng / .) luôn hợp lệ
      if (!nextCh || !/[0-9a-z]/.test(nextCh)) { best = id; continue; }
      // Cho phép viết liền dạng "d9301" (3 chữ số phòng sau mã tòa 2 ký tự như d9/c2/b1, tránh "c10" bị nhầm là "c1")
      if (/^[a-z]\d$/.test(k) && /^\d{3}$/.test(t.slice(k.length))) best = id;
    }
    return best;
  }
  els.ktxSel.innerHTML = D.dorms.map((d) => '<option value="' + d.id + '">' + esc(d.name) + '</option>').join('');

  /* ── Sự kiện ───────────────────────────────────────── */
  // Chỉ khi người dùng tự bật ✦: bấm nút nào thì con trỏ dựng lại mục chứa nút đó.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button, [role="button"]');
    if (!b || b.dataset.rb === 'off' || b.closest('#swarm, .leaflet-container, .modal, .ask')) return;
    rb(rbEl(section(b), null, { delay: 0 }));
  }, true);
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.type === 'search' || t.type === 'file' || t.closest('.modal')) return;
    if (t.matches('select, input')) rb(rbEl(section(t), null, { delay: 0 }));
  }, true);

  function clearNeeds() {
    state.needs.clear();
    onChange('needs');
  }
  function userClearRoute() {
    clearRoute();
    rb(rbMap('Xóa tuyến'));
  }

  function setT(v, live) {
    const T = clamp(Math.round(Number(v)) || 1, 1, 240);
    if (T === state.T) return;
    state.T = T;
    onChange('time', live);
  }
  els.tMinus.addEventListener('click', () => setT(state.T - (state.T <= 10 ? 1 : 5)));
  els.tPlus.addEventListener('click', () => setT(state.T + (state.T < 10 ? 1 : 5)));
  els.tRange.addEventListener('input', () => setT(els.tRange.value, true));
  els.tRange.addEventListener('change', () => onChange('time'));
  els.tInput.addEventListener('input', () => { const v = Number(els.tInput.value); if (v >= 1) setT(v, true); });
  els.tInput.addEventListener('change', () => { els.tInput.value = state.T; onChange('time'); });
  els.tInput.addEventListener('blur', () => { els.tInput.value = state.T; });
  els.tChips.addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) setT(c.dataset.t); });

  els.needs.addEventListener('click', (e) => {
    const b = e.target.closest('.need');
    if (!b || b.disabled) return;
    const id = b.dataset.need;
    if (state.needs.has(id)) state.needs.delete(id); else state.needs.add(id);
    onChange('needs');
  });
  els.needsClear.addEventListener('click', clearNeeds);

  els.filters.addEventListener('click', (e) => {
    const c = e.target.closest('[data-filter]');
    if (!c || c.disabled) return;
    const id = c.dataset.filter;
    if (state.filters.has(id)) state.filters.delete(id); else state.filters.add(id);
    onChange('needs');
  });
  els.sort.addEventListener('change', () => { state.sort = els.sort.value; onChange('filter'); });

  els.where.addEventListener('change', () => {
    state.originId = els.where.value;
    if (state.originId !== 'custom') state.gps = false;
    onChange('origin');
    panToVisible([getOrigin().lat, getOrigin().lng]);
  });
  els.next.addEventListener('change', () => {
    state.nextId = els.next.value;
    if (!state.nextId) state.room = '';
    else if (state.room && detectBuilding(state.room) && detectBuilding(state.room) !== state.nextId) state.room = '';
    buildNextSelect();
    onChange('origin');
  });
  let roomT = 0;
  els.room.addEventListener('input', () => {
    clearTimeout(roomT);
    roomT = setTimeout(() => {
      state.room = els.room.value.trim();
      const b = detectBuilding(state.room);
      if (b && b !== state.nextId) { state.nextId = b; els.next.value = b; }
      els.nextHint.textContent = state.nextId
        ? tr('Đã tính cả đường từ chỗ nghỉ tới lớp {0}.', getNext().label)
        : tr('Chưa nhận ra tòa — chọn tòa trong danh sách bên cạnh.');
      onChange('origin');
    }, 350);
  });

  els.ktx.checked = state.inKtx;
  els.ktxWrap.hidden = !state.inKtx;
  els.ktxSel.value = state.ktxId;
  els.ktx.addEventListener('change', () => {
    state.inKtx = els.ktx.checked;
    if (state.inKtx && dormById.has(state.originId)) state.ktxId = state.originId;
    els.ktxSel.value = state.ktxId;
    els.ktxWrap.hidden = !state.inKtx;
    onChange('ktx');
    if (state.inKtx) toast(tr('Đã thêm lựa chọn về phòng KTX {0} (nếu đủ thời gian).', dormById.get(state.ktxId).code));
  });
  els.ktxSel.addEventListener('change', () => { state.ktxId = els.ktxSel.value; onChange('ktx'); });

  let qT = 0;
  els.q.addEventListener('input', () => {
    clearTimeout(qT);
    qT = setTimeout(() => { state.q = els.q.value; onChange('filter'); }, 150);
  });

  els.btnPick.addEventListener('click', () => (picking ? stopPick() : startPick()));
  els.pickCancel.addEventListener('click', stopPick);

  map.on('click', (e) => {
    if (!picking) return;
    stopPick();
    setCustomOrigin(e.latlng.lat, e.latlng.lng, 'pick');
  });
  map.on('dragstart', () => {
    if (isMobile() && !panelMin && sheet.state !== 'peek') setSheet('peek');
  });
  // Chỉ vẽ marker trong vùng bản đồ đang nhìn khi di chuyển/thu phóng (Task A13)
  map.on('moveend', () => renderMarkers(false));

  els.list.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (a) {
      if (a.dataset.act === 'quick-route') {
        openDetail(a.dataset.id, { fly: false });
        showRoute(a.dataset.id);
      }
      else if (a.dataset.act === 'clear-needs') clearNeeds();
      else if (a.dataset.act === 'clear-filters') { state.filters.clear(); onChange('needs'); }
      else if (a.dataset.act === 'clear-q') {
        els.q.value = ''; state.q = '';
        onChange('filter');
      }
      else if (a.dataset.act === 'time') setT(a.dataset.t);
      return;
    }
    const c = e.target.closest('.card');
    if (c) openDetail(c.dataset.id);
  });
  let hoverId = null;
  function setHover(id) {
    if (id === hoverId) return;
    const old = hoverId && mkEl(hoverId);
    if (old) old.classList.remove('is-hover');
    hoverId = id;
    const el = id && mkEl(id);
    if (el) el.classList.add('is-hover');
  }
  els.list.addEventListener('mouseover', (e) => {
    const c = e.target.closest('.card');
    setHover(c ? c.dataset.id : null);
  });
  els.list.addEventListener('mouseleave', () => setHover(null));

  els.viewDetail.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'back') closeDetail();
    else if (act === 'route') showRoute(state.selected);
    else if (act === 'clear-route') userClearRoute();
    else if (act === 'open') openDetail(a.dataset.id);
    else if (act === 'planb') { openDetail(a.dataset.id, { fly: false }); showRoute(a.dataset.id); }
    else if (act === 'crowd') {
      $$('[data-act="crowd"]', els.viewDetail).forEach((b) => { b.disabled = true; });
      await sendCrowd(state.selected, Number(a.dataset.level));
    }
    else if (act === 'write') openReviewForm(state.selected);
    else if (act === 'more') { state.showAllReviews = true; const r = rowFor(state.selected); if (r) renderDetail(r, true); }
    else if (act === 'photo') openPhoto(a.dataset.src);
    else if (act === 'flag') {
      if (!confirm(tr('Báo cáo đánh giá này là không phù hợp? Đánh giá có từ {0} lượt báo cáo sẽ tự ẩn.', RV.HIDE_AT))) return;
      try { await RV.flag(a.dataset.id, state.selected); toast('Đã báo cáo — đánh giá này đã được ẩn với bạn.'); }
      catch (ex) { toast(ex.message || 'Không gửi được báo cáo.', 4000); }
    }
    else if (act === 'delete-review') {
      if (!confirm(tr('Xóa đánh giá này của bạn khỏi cơ sở dữ liệu?'))) return;
      try { await RV.deleteReview(a.dataset.id, state.selected); toast('Đã xóa đánh giá của bạn.'); }
      catch (ex) { toast(ex.message || 'Không xóa được đánh giá.', 4000); }
    }
    else if (act === 'refresh-google') {
      const r = rowFor(state.selected);
      if (r) { googleState.delete(r.p.id); loadGooglePlace(r.p, true); }
    }
    else if (act === 'focus') {
      const r = rowFor(state.selected);
      if (r) {
        if (isMobile()) setSheet('peek');
        setTimeout(() => panToVisible([r.p.lat, r.p.lng], 18), 50);
        rb(rbMap(r.p.short || r.p.name));
      }
    }
  });

  els.routeChipMain.addEventListener('click', () => { if (state.route) openDetail(state.route.id, { fly: false }); });
  els.routeChipX.addEventListener('click', userClearRoute);

  if (els.btnAuth) els.btnAuth.addEventListener('click', () => openAuthModal('login'));
  if (Auth) Auth.onChange(() => { syncAuthBtn(); if (state.selected) { const r = rowFor(state.selected); if (r) renderDetail(r, true); } });
  els.btnMin.addEventListener('click', minimizePanel);
  els.fab.addEventListener('click', restorePanel);

  els.zIn.addEventListener('click', () => { map.zoomIn(); rb(rbMap('Phóng to')); });
  els.zOut.addEventListener('click', () => { map.zoomOut(); rb(rbMap('Thu nhỏ')); });
  els.cHome.addEventListener('click', () => { panToVisible([D.center.lat, D.center.lng], 17); rb(rbMap('Khuôn viên')); });
  els.cMe.addEventListener('click', () => { const o = getOrigin(); panToVisible([o.lat, o.lng], 18); rb(rbMap(o.short)); });
  els.cSwarm.addEventListener('click', () => {
    const on = !swarm.enabled;
    swarm.setEnabled(on);
    syncSwarmBtn();
    if (!on) revealAllMarkers(false);
    else {
      const waves = panelMin ? [[rbEl(els.fab, 'Tìm chỗ nghỉ', { delay: 0 })]] : rbPanelWaves();
      waves[0].push(rbEl(els.mapCtrl, null, { delay: 0 }), rbMap());
      rbWaves(waves);
      swarm.whenIdle(4000).then(() => runNodes(true));
    }
    toast(on ? 'Đã bật hiệu ứng Swarm.' : 'Đã tắt hiệu ứng Swarm.');
  });

  /* ── Đổi tiếng Việt / tiếng Nhật ngay tại chỗ (giữ nguyên lựa chọn, tuyến đường, địa điểm đang xem) ── */
  function syncLangBtn() {
    const ja = I.lang === 'ja';
    els.btnLang.textContent = ja ? 'Việt' : '日本語';
    els.btnLang.lang = ja ? 'vi' : 'ja';
    els.btnLang.title = els.btnLang.ariaLabel = ja ? 'Chuyển sang tiếng Việt' : '日本語に切り替える';
  }
  els.btnLang.addEventListener('click', () => {
    I.setLang(I.lang === 'ja' ? 'vi' : 'ja');
    syncLangBtn();
    syncAuthBtn();
    els.toast.classList.remove('is-show');
    buildChoices();
    buildOriginSelect();
    buildNextSelect();
    markersLayer.clearLayers();          // nhãn phút trên marker cũng đổi
    markers.clear();
    render(false);
    renderRouteChip();
    if (!els.ask.hidden) showAsk(els.ask.dataset.id);
    measurePeek();
    applySheet();
  });
  syncLangBtn();

  els.panel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') swarm.setDim(true); });
  els.panel.addEventListener('pointerleave', () => swarm.setDim(false));

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!els.modal.hidden) closeModal();
    else if (picking) stopPick();
    else if (state.selected) closeDetail();
  });

  let toastT = 0;
  function toast(msg, ms) {
    els.toast.textContent = tr(msg);
    els.toast.classList.add('is-show');
    clearTimeout(toastT);
    toastT = setTimeout(() => els.toast.classList.remove('is-show'), ms || 2800);
  }

  let resizeT = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { measurePeek(); applySheet(); }, 120);
  });
  mqMobile.addEventListener('change', () => { measurePeek(); if (isMobile()) setSheet('peek'); else applySheet(); });

  /* ── Ngoại tuyến ───────────────────────────────────── */
  function syncOnline() {
    els.offline.hidden = navigator.onLine !== false;
    if (state.selected) { const r = rowFor(state.selected); if (r) renderDetail(r, true); }
  }
  addEventListener('online', syncOnline);
  addEventListener('offline', syncOnline);
  syncOnline();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* bỏ qua */ }));
  }

  /* ── Đánh giá & mức đông: cập nhật danh sách / chi tiết khi có dữ liệu mới ── */
  let socialRaf = 0;
  RV.onChange(() => {
    cancelAnimationFrame(socialRaf);
    socialRaf = requestAnimationFrame(() => {
      compute();
      renderList();
      renderMarkers(false);
      if (state.selected) { const r = rowFor(state.selected); if (r) renderDetail(r, true); }
    });
  });
  RV.init();
  setInterval(() => { if (!document.hidden) renderList(); }, 60000);   // nhãn "5' trước" luôn đúng

  // tiện cho việc gỡ lỗi trong DevTools
  window.__nghiDau = { map, state, swarm, render, Auth, Reviews: RV, Router };

  /* ── Khởi động ─────────────────────────────────────── */
  syncAuthBtn();
  buildOriginSelect();
  buildNextSelect();
  // Khởi tạo đồ thị đường đi bộ ngay lúc mở trang (paths.js đã tải defer) để mọi khoảng cách & thời gian là đường đi bộ thật
  Router.ready().then(() => {
    walkCache.oKey = '';
    walkCache.nKey = '';
    render(false);
  }).catch(() => {});
  render(true);
  if (isMobile()) {
    measurePeek();
    // Mở sẵn nấc half để thấy ngay kết quả mặc định → tối đa 2 chạm tới chỉ đường trên điện thoại (Task A12)
    setSheet('half');
  } else {
    applySheet();
  }
  panToVisible([D.center.lat, D.center.lng], 17, false);
  locateOnStart();
})();
