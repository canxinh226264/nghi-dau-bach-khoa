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
  const fmtDist = (m) => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km');
  const fmtMin = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace('.', ','));
  const fmtClock = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const fmtAvg = (v) => v.toFixed(1).replace('.', ',');
  const addMin = (d, m) => new Date(d.getTime() + m * 60000);
  function timeAgo(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'vừa xong';
    if (m < 60) return m + ' phút trước';
    const h = Math.round(m / 60);
    if (h < 24) return h + ' giờ trước';
    const d = Math.round(h / 24);
    return d < 30 ? d + ' ngày trước' : new Date(t).toLocaleDateString('vi-VN');
  }
  const fmtDate = (iso) => { const p = String(iso).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso; };
  function starsHTML(v, big) {
    const pct = clamp((v / 5) * 100, 0, 100);
    return '<span class="stars' + (big ? ' is-big' : '') + '" aria-label="' + fmtAvg(v) + ' trên 5 sao">' +
      '<span class="stars-on" style="width:' + pct + '%">★★★★★</span>★★★★★</span>';
  }

  const needById = Object.fromEntries(D.needs.map((n) => [n.id, n]));
  const placeById = new Map(D.places.map((p) => [p.id, p]));
  const dormById = new Map(D.dorms.map((d) => [d.id, d]));
  const kindOf = (p) => D.kinds[p.kind] || D.kinds.hall;
  const filterById = Object.fromEntries(SP.FILTERS.map((f) => [f.id, f]));
  const CROWD_LABEL = SP.LABEL.crowd;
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
    btnAuth: $('#btnAuth'), btnMin: $('#btnMin'), fab: $('#fab'), fabCount: $('#fabCount'),
    routeChip: $('#routeChip'), routeChipMain: $('#routeChipMain'), routeChipX: $('#routeChipX'),
    pickBanner: $('#pickBanner'), pickCancel: $('#pickCancel'), toast: $('#toast'), swarm: $('#swarm'),
    ask: $('#ask'), offline: $('#offline'), modal: $('#modal'), modalCard: $('#modalCard'),
  };

  $$('[data-icon]').forEach((el) => { el.innerHTML = svg(el.dataset.icon); });

  /* ── Swarm ─────────────────────────────────────────────
   * Theo phỏng vấn (6/13 thấy lag, 2/13 thấy con trỏ che nội dung):
   *  - điện thoại: mặc định TẮT
   *  - máy tính: chỉ chạy đoạn mở màn ở lần mở trang đầu tiên, sau đó tự tắt
   *  - thao tác (đổi thời gian, nhu cầu…) cập nhật ngay, không "dựng lại" bằng con trỏ
   *  - ai thích thì bấm ✦ để bật lại đầy đủ như cũ */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(hover: none), (pointer: coarse)').matches;
  const swarmPref = store.get('swarm', null);           // null = chưa tự chọn
  const autoIntro = swarmPref === null && !isMobile() && !coarse && !reduceMotion && !store.get('introSeen', false);
  let fullFx = swarmPref === true;                       // dựng lại theo từng thao tác
  const swarm = new window.Swarm(els.swarm, {
    enabled: fullFx || autoIntro,
    center: () => visibleCenter(),
    hidden: '.is-min, .is-unbuilt',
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
    return Object.assign({ el, label: label || labelOf(el), delay: 60 }, o);
  }
  function rbMap(label) {
    return {
      key: 'map', label: label || 'Bản đồ', veil: 0.45, tone: 'var(--bg)', delay: 60,
      rect: () => {
        const i = insets(), m = 20;
        return { left: i.l + m, top: i.t + m, right: innerWidth - i.r - m, bottom: innerHeight - i.b - m };
      },
    };
  }
  const clip = (t) => { if (t && t.el && !t.clipEl && els.scroll.contains(t.el)) t.clipEl = els.scroll; return t; };
  function rb() {
    if (!swarm.enabled || !fullFx) return;
    swarm.rebuild(Array.prototype.filter.call(arguments, Boolean).map(clip));
  }
  function rbWaves(waves) {
    if (!swarm.enabled || !fullFx) return;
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
  function getOrigin() {
    if (state.originId === 'custom' && state.custom) {
      return { id: 'custom', name: state.custom.label, short: state.custom.short, lat: state.custom.lat, lng: state.custom.lng, isCustom: true };
    }
    const p = placeById.get(state.originId) || dormById.get(state.originId) || placeById.get('D3');
    return { id: p.id, name: p.name, short: p.short || p.name, lat: p.lat, lng: p.lng };
  }

  /** lớp tiếp theo: null = quay lại chỗ cũ */
  function getNext() {
    if (!state.nextId) return null;
    const p = placeById.get(state.nextId);
    if (!p) return null;
    const room = state.room.trim();
    const short = p.short || p.name;
    let label = short;
    if (room) label = norm(room).startsWith(norm(p.id)) ? room.toUpperCase() : short + ' · phòng ' + room;
    return { id: p.id, name: p.name, short, label, lat: p.lat, lng: p.lng };
  }

  function myDormPlace() {
    const d = dormById.get(state.ktxId) || D.dorms[0];
    return {
      id: 'my-dorm', kind: 'dorm', name: 'Phòng KTX ' + d.code + ' của bạn', short: 'Phòng ' + d.code,
      lat: d.lat, lng: d.lng, needs: ['quiet', 'work'], area: 'campus',
      desc: 'Về phòng ở ' + d.name + ' để nghỉ trưa, chợp mắt, cất đồ hoặc thay đồ. Thời gian đã tính cả đi về tòa ' + d.code + ' và quay lại.',
      tip: 'Nếu ngủ trưa, hãy đặt báo thức sớm hơn giờ phải rời phòng vài phút.',
    };
  }

  /** Rảnh quá ngắn: nghỉ tại chỗ — hoặc nếu tiết sau ở tòa khác thì tới lớp sớm và nghỉ ở đó. */
  function herePlace(o, nx) {
    if (nx && distM(o, nx) >= 40) {
      return {
        id: '__here', kind: 'here', name: 'Tới lớp sớm, nghỉ ở ' + nx.short, short: 'Nghỉ ở ' + nx.short,
        lat: nx.lat, lng: nx.lng, needs: ['quiet'], toNext: true,
        desc: 'Thời gian quá ngắn để đi đâu thêm. Đi thẳng tới ' + nx.label + ', ngồi ở sảnh hoặc hành lang, uống nước và thả lỏng tới giờ vào lớp.',
        tip: 'Đứng dậy vươn vai, nhìn ra xa 20 giây để mắt đỡ mỏi.',
      };
    }
    return {
      id: '__here', kind: 'here',
      name: o.isCustom ? 'Nghỉ ngay tại chỗ' : 'Nghỉ ngay tại ' + o.name,
      short: 'Tại chỗ', lat: o.lat, lng: o.lng, needs: ['quiet'],
      desc: o.isCustom
        ? 'Thời gian quá ngắn để đi đâu xa. Tìm một chỗ ngồi gần nhất, uống nước, nhắm mắt thư giãn vài phút.'
        : 'Thời gian quá ngắn để đi đâu xa. Ngồi lại ở sảnh, hành lang hoặc phòng học trống của ' + o.name + ', uống nước và thả lỏng vài phút.',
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
      if (q && !norm(p.name + ' ' + (p.short || '') + ' ' + kindOf(p).label).includes(q)) continue;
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
        if (S === 'calm') return crowdLevel(a.p) - crowdLevel(b.p) || a.inf.noise - b.inf.noise || a.walk - b.walk;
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
  els.tChips.innerHTML = TIME_CHIPS.map((t) => '<button type="button" class="chip" data-t="' + t + '">' + t + '\'</button>').join('');

  els.needs.innerHTML = D.needs.map((n) =>
    '<button type="button" class="need" data-need="' + n.id + '" style="--c:' + n.color + '" aria-pressed="false">' +
      '<span class="ic">' + svg(n.icon) + '</span>' +
      '<span class="need-txt"><b>' + esc(n.label) + '</b><small>' + esc(n.hint) + '</small></span>' +
      '<span class="cnt"></span>' +
    '</button>').join('');

  els.filters.innerHTML = SP.FILTERS.map((f) =>
    '<button type="button" class="chip" data-filter="' + f.id + '" aria-pressed="false">' + esc(f.label) + '</button>').join('');
  els.sort.value = state.sort;

  function renderTime() {
    const T = state.T;
    if (document.activeElement !== els.tInput) els.tInput.value = T;
    els.tRange.value = Math.min(T, 180);
    els.tRange.style.setProperty('--p', ((Math.min(T, 180) - 1) / 179) * 100 + '%');
    $$('.chip', els.tChips).forEach((c) => c.classList.toggle('is-on', Number(c.dataset.t) === T));
    if (state.short) {
      els.ruleNote.textContent = '< ' + D.shortBreak + '\' · mua nước / nghỉ tại chỗ';
      els.ruleNote.classList.add('is-warn');
    } else {
      const half = fmtMin(T / 2);
      els.ruleNote.textContent = 'đi + về ≤ ' + half + '\' · nghỉ ≥ ' + half + '\'';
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
      const ago = c.minsAgo ? c.minsAgo + (compact ? '\' trước' : ' phút trước') : 'vừa xong';
      return '<span class="crowd-b lv-' + c.level + '" title="' + c.n + ' lượt báo trong 60 phút">' +
        '<i></i>' + CROWD_LABEL[c.level] + ' · ' + ago + '</span>';
    }
    // Không có báo cáo trong 60 phút: dùng mức đông khảo sát của Team A, ghi rõ "theo khảo sát" (Task B8)
    const inf = SP.info(p);
    const slot = SP.slotOf(new Date());
    const lv = inf.crowd && inf.crowd[slot];
    if (!lv) return '';
    return '<span class="crowd-b lv-' + lv + ' is-survey" title="Mức đông thường gặp vào ' + SP.SLOT_LABEL[slot] + ' (dữ liệu khảo sát)">' +
      '<i></i>' + CROWD_LABEL[lv] + ' · theo khảo sát</span>';
  }
  function ratingBadge(p) {
    const s = RV.summary(p.id);
    return s.count ? '<span class="rate-b">★ ' + fmtAvg(s.avg) + ' <small>(' + s.count + ')</small></span>' : '';
  }

  function cardHTML(r) {
    const p = r.p, k = kindOf(p), nx = getNext();
    const shown = state.needs.size && !state.short ? p.needs.filter((n) => state.needs.has(n)) : p.needs;
    const tags = shown.map((n) => '<span class="tg" style="--c:' + needById[n].color + '">' + esc(needById[n].label) + '</span>').join('');
    // Task A2: hiện rõ "đi X' → nghỉ Y' → về lớp Z'" trên mỗi thẻ kết quả
    let flowTxt;
    if (p.id === '__here') flowTxt = r.go ? 'đi ' + r.go + '\' → nghỉ ' + r.rest + '\'' : 'tại chỗ · nghỉ ' + r.rest + '\'';
    else if (nx) flowTxt = 'đi ' + r.go + '\' → nghỉ ' + r.rest + '\' → về lớp ' + r.back + '\'';
    else flowTxt = r.go === 0 ? 'tại chỗ · nghỉ ' + r.rest + '\'' : 'đi ' + r.go + '\' → nghỉ ' + r.rest + '\' → về ' + r.back + '\'';
    const active = p.id === state.selected ? ' is-active' : '';
    const cost = p.id === '__here' ? '' : r.inf.cond === 'free' || r.inf.cond === 'card' ? 'Miễn phí' : '';
    const planBTag = r.planBFor ? '<span class="planb-chip">Plan B thay cho ' + esc(r.planBFor) + '</span>' : '';
    const quickGo = p.id === '__here' && r.walk === 0 ? '' :
      '<button type="button" class="card-go" data-act="quick-route" data-id="' + esc(p.id) + '" aria-label="Chỉ đường tới ' + esc(p.name) + '" title="Chỉ đường ngay (1 chạm)">' + svg('nav') + '</button>';
    return '<li class="card-row">' +
      '<button type="button" class="card' + active + '" data-id="' + esc(p.id) + '" style="--c:' + k.color + '">' +
        '<span class="pin">' + svg(k.icon) + '</span>' +
        '<span class="card-main">' +
          '<span class="card-title">' + esc(p.name) + '</span>' +
          '<span class="card-sub">' + esc(k.label) + (r.m && p.id !== '__here' ? ' · ' + fmtDist(r.m) : '') + (cost ? ' · ' + cost : '') + '</span>' +
          '<span class="card-flow">' + svg('walk') + flowTxt + '</span>' +
          '<span class="tgs">' + planBTag + ratingBadge(p) + crowdBadge(p, true) + tags + '</span>' +
        '</span>' +
        '<span class="card-time"><b>' + r.rest + '\'</b><small>nghỉ</small></span>' +
      '</button>' + quickGo + '</li>';
  }

  let lastListSig = '';
  function renderList(force) {
    const rows = state.results, n = rows.length, o = getOrigin(), nx = getNext();
    const route = 'từ ' + o.short + (nx ? ' → lớp ' + nx.label : '');
    if (state.short) {
      const drinks = rows.filter((r) => r.p.id !== '__here').length;
      els.resTitle.textContent = 'Gợi ý cho ' + state.T + ' phút';
      els.resSub.textContent = route;
      els.advice.innerHTML =
        '<div class="advice"><i>' + svg('warn') + '</i><div>' +
          '<b>Chỉ có ' + state.T + ' phút — đừng đi xa</b>' +
          '<p>' + (nx && distM(o, nx) >= 40
            ? 'Nên đi thẳng tới ' + esc(nx.label) + ' rồi nghỉ ở đó' + (drinks ? ', hoặc tạt qua mua nước nếu kịp.' : '.')
            : drinks
              ? 'Nên mua nước ở điểm gần nhất rồi quay lại, hoặc nghỉ ngay tại ' + esc(o.short) + '.'
              : 'Không có điểm mua nước nào đủ gần để đi và về kịp. Nghỉ ngay tại ' + esc(o.short) + ' là hợp lý nhất.') +
          '</p></div></div>';
    } else {
      els.advice.innerHTML = '';
      els.resTitle.textContent = n ? n + ' nơi phù hợp' : 'Chưa có nơi phù hợp';
      els.resSub.textContent = route;
    }

    const html = !n
      ? '<li class="empty">' + svg('search') +
          '<div>' + (state.q ? 'Không có kết quả khớp “' + esc(state.q) + '”.' :
            'Với ' + state.T + ' phút rảnh, không có nơi nào vừa nhu cầu vừa đảm bảo nghỉ ≥ ½ thời gian.') + '</div>' +
          '<div class="empty-actions">' +
            (state.q ? '<button type="button" class="btn btn-ghost btn-sm" data-act="clear-q">Xóa từ khóa</button>' : '') +
            (state.needs.size ? '<button type="button" class="btn btn-ghost btn-sm" data-act="clear-needs">Bỏ lọc nhu cầu</button>' : '') +
            (state.filters.size ? '<button type="button" class="btn btn-ghost btn-sm" data-act="clear-filters">Bỏ lọc nhanh</button>' : '') +
            (TIME_CHIPS.find((t) => t > state.T) ? '<button type="button" class="btn btn-ghost btn-sm" data-act="time" data-t="' + TIME_CHIPS.find((t) => t > state.T) + '">Thử ' + TIME_CHIPS.find((t) => t > state.T) + ' phút</button>' : '') +
          '</div>' +
        '</li>'
      : rows.map(cardHTML).join('') +
        (state.closed ? '<li class="list-note">' + svg('clock') + 'Đã ẩn ' + state.closed + ' nơi đang đóng cửa lúc này (đã ưu tiên Plan B nếu có).</li>' : '');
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
    const badge = walk > 0 ? '<span class="mk-min">' + walk + '\'</span>' : '';
    return L.divIcon({
      className: 'mk-wrap',
      html: '<div class="mk' + (hidden ? ' is-hidden' : '') + '" style="--c:' + k.color + '">' + svg(k.icon) + badge + '</div>',
      iconSize: [30, 30], iconAnchor: [15, 15], tooltipAnchor: [0, -14],
    });
  }
  const mkEl = (id) => { const m = markers.get(id); const el = m && m.getElement(); return el ? el.querySelector('.mk') : null; };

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
      const tip = esc(r.p.short || r.p.name) + ' · ' + (r.walk ? 'tổng ' + r.walk + '\' đi bộ' : 'tại chỗ');
      let mk = markers.get(r.p.id);
      if (!mk) {
        mk = L.marker([r.p.lat, r.p.lng], { icon: markerIcon(r.p, hide, r.walk), riseOnHover: true, keyboard: true, alt: r.p.name });
        mk._walk = r.walk;
        mk.bindTooltip(tip, { direction: 'top', className: 'mk-tip' });
        const id = r.p.id;
        mk.on('click', () => openDetail(id));
        markersLayer.addLayer(mk);
        markers.set(id, mk);
      } else {
        mk.setLatLng([r.p.lat, r.p.lng]);
        if (mk._walk !== r.walk) {
          mk._walk = r.walk;
          mk.setIcon(markerIcon(r.p, false, r.walk));
        }
        mk.setTooltipContent(tip);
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
      const el = mkEl(id);
      if (el) el.classList.toggle('is-active', id === state.selected);
      mk.setZIndexOffset(id === state.selected ? 1000 : 0);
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
    originMarker.setTooltipContent('Bạn ở đây · ' + esc(o.short));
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
      nextMarker.setTooltipContent('Tiết sau · ' + esc(nx.label));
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
          label: (r.p.short || r.p.name) + ' · ' + (r.walk ? 'tổng ' + r.walk + '\' đi bộ' : 'tại chỗ'),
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
    return '<div class="info-row">' + svg(icon) + '<span class="info-k">' + label + '</span>' +
      '<span class="info-v">' + value + (est ? ' <em class="est" title="Chưa khảo sát thực tế">ước tính</em>' : '') + '</span></div>';
  }

  function infoHTML(p, inf, os) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const est = !inf.verified;
    const hours = inf.hours
      ? esc(inf.hours) + (os.text ? ' · <b class="' + (os.open ? 'ok' : 'bad') + '">' + esc(os.text) + '</b>' : '') +
        (inf.hoursSource === 'osm' ? ' <em class="est" title="Lấy từ OpenStreetMap">OSM</em>' : '')
      : '<span class="muted">Chưa có dữ liệu</span>';
    const slot = SP.slotOf(new Date());
    // Hàng chip nhanh trong hộp chi tiết (Task A9): Đang mở/Đã đóng, điều kiện, ổ điện, độ ồn, chi phí, mức đông khung giờ hiện tại
    const quickChips = [
      os.open != null ? '<span class="ichip ' + (os.open ? 'is-ok' : 'is-bad') + '">' + esc(os.open ? 'Đang mở' : 'Đã đóng') + '</span>' : '',
      '<span class="ichip">' + esc(SP.LABEL.cond[inf.cond] || inf.condText) + '</span>',
      '<span class="ichip">Ổ điện: ' + esc(SP.LABEL.outlet[inf.outlet] || '—') + '</span>',
      '<span class="ichip">Độ ồn: ' + esc(SP.LABEL.noise[inf.noise] || '—') + '</span>',
      '<span class="ichip">' + esc(SP.costText(inf.cost)) + '</span>',
      inf.crowd && inf.crowd[slot]
        ? '<span class="ichip lv-' + inf.crowd[slot] + '">' + esc(CROWD_LABEL[inf.crowd[slot]]) + ' (' + SP.SLOT_LABEL[slot] + ')</span>' : '',
    ].filter(Boolean).join('');
    const head = inf.verified
      ? '<div class="src is-ok">' + svg('shield') + '<span>Đã kiểm tra ngày ' + esc(fmtDate(inf.verifiedAt)) + (inf.by ? ' · ' + esc(inf.by) : '') + '</span></div>'
      : '<div class="src">' + svg('info') + '<span><b>Chưa kiểm tra</b> — một số thông tin đang ước tính theo loại địa điểm.</span></div>';
    return '<div class="block"><div class="block-title">Thông tin địa điểm</div>' +
      '<div class="info-chips">' + quickChips + '</div>' + head +
      '<div class="info-grid">' +
        infoRow('clock', 'Giờ mở cửa', hours, false) +
        infoRow('door', 'Điều kiện', esc(inf.condText), est) +
        infoRow('plug', 'Ổ điện', esc(SP.LABEL.outlet[inf.outlet] || '—'), est) +
        infoRow('seat', 'Chỗ ngồi', esc(SP.LABEL.seats[inf.seats] || '—'), est) +
        infoRow('volume', 'Độ ồn', esc(SP.LABEL.noise[inf.noise] || '—'), est) +
        infoRow('coin', 'Chi phí', esc(SP.costText(inf.cost)), est) +
        (inf.crowd && inf.crowd[slot]
          ? infoRow('users', 'Thường gặp', esc(CROWD_LABEL[inf.crowd[slot]]) + ' vào ' + SP.SLOT_LABEL[slot], false) : '') +
      '</div>' +
      (inf.note ? '<p class="desc sm">' + esc(inf.note) + '</p>' : '') +
    '</div>';
  }

  function planBHTML(p, os) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const b = SP.planB(p, new Date());
    if (!b) return '';
    const q = b.place, k = kindOf(q), mins = walkMin(b.m);
    return '<div class="block"><div class="block-title">Nếu đầy / đóng cửa → Plan B</div>' +
      '<button type="button" class="planb' + (os.open === false ? ' is-hot' : '') + '" data-act="planb" data-id="' + esc(q.id) + '" style="--c:' + k.color + '">' +
        '<span class="pin">' + svg(k.icon) + '</span>' +
        '<span class="planb-main"><b>' + esc(q.name) + '</b>' +
          '<small>' + esc(k.label) + ' · cách đây ' + fmtDist(b.m) + (mins ? ' (~' + mins + '\' đi bộ)' : ' (ngay cạnh)') + '</small>' +
          '<small class="muted">' + (b.auto ? 'Gợi ý tự động · bấm để mở & chỉ đường' : 'Nhóm đã kiểm tra · bấm để mở & chỉ đường') + '</small>' +
        '</span>' + svg('nav') +
      '</button></div>';
  }

  function crowdHTML(p) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const c = RV.crowdNow(p.id);
    const inf = SP.info(p), slot = SP.slotOf(new Date());
    const typical = inf.crowd && inf.crowd[slot];
    const now = c
      ? '<div class="crowd-now lv-' + c.level + '"><i></i><b>' + CROWD_LABEL[c.level] + ' · ' +
          (c.minsAgo ? c.minsAgo + ' phút trước' : 'vừa xong') + '</b><span>' + c.n + ' lượt báo trong 60 phút</span></div>'
      : typical
        ? '<div class="crowd-now lv-' + typical + '"><i></i><b>' + CROWD_LABEL[typical] + ' · theo khảo sát</b><span>Thường gặp vào ' + SP.SLOT_LABEL[slot] + ' (chưa có báo cáo trong 60 phút)</span></div>'
        : '<div class="crowd-now"><i></i><b>Chưa ai báo</b><span>trong 60 phút qua</span></div>';
    const can = RV.canCrowd(p.id);
    const ask = can.ok
      ? '<div class="crowd-ask"><span>Bạn đang ở đây? Báo nhanh bằng 1 chạm:</span>' +
          [1, 2, 3].map((l) => '<button type="button" class="chip lv-' + l + '" data-act="crowd" data-level="' + l + '">' + CROWD_LABEL[l] + '</button>').join('') +
        '</div>'
      : '<div class="crowd-ask is-done">' + svg('check') + '<span>Cảm ơn! Bạn đã báo “' + CROWD_LABEL[can.level] + '” — báo lại sau ' + can.waitMin + ' phút.</span></div>';
    return '<div class="block" id="crowd-now"><div class="block-title">Mức đông lúc này</div>' + now + ask + '</div>';
  }

  function reviewsHTML(p) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const all = RV.list(p.id);
    const s = RV.summary(p.id);
    const shown = state.showAllReviews ? all : all.slice(0, 5);
    const can = RV.canReview(p.id);
    const isOff = navigator.onLine === false;
    const items = shown.map((r) => {
      const mine = r.mine || (r.uid && r.uid === RV.uid);
      const isSeed = r.isSeed || r.author === 'Nhóm khảo sát';
      const who = mine
        ? 'Bạn' + (r.author && r.author !== 'Bạn' ? ' (' + esc(r.author) + ')' : '')
        : isSeed
          ? '<span class="rv-author-seed">Nhóm khảo sát</span>'
          : esc(r.author || 'Ẩn danh');
      const remotePhoto = r.photo && /^https?:\/\//i.test(r.photo);
      const photoEl = r.photo
        ? (isOff && remotePhoto
            ? '<div class="rv-photo-off">' + svg('wifiOff') + 'Ảnh đánh giá sẽ tải khi có mạng</div>'
            : '<button type="button" class="rv-photo" data-act="photo" data-src="' + esc(r.photo) + '" aria-label="Xem ảnh lớn"><img src="' + esc(r.photo) + '" alt="Ảnh đánh giá" loading="lazy" decoding="async"></button>')
        : '';
      const actBtn = mine && !isSeed
        ? '<button type="button" class="link rv-flag rv-del" data-act="delete-review" data-id="' + esc(r.id) + '">Xóa</button>'
        : '<button type="button" class="link rv-flag" data-act="flag" data-id="' + esc(r.id) + '">Báo cáo</button>';
      return '<li class="rv">' +
        '<div class="rv-top">' + starsHTML(r.rating) + '<span class="rv-meta">' + who + ' · ' + esc(timeAgo(r.t)) + '</span></div>' +
        (r.tags.length || r.crowd ? '<div class="rv-tags">' +
          (r.crowd ? '<span class="crowd-b lv-' + r.crowd + '"><i></i>Lúc đó: ' + CROWD_LABEL[r.crowd] + '</span>' : '') +
          r.tags.map((t) => '<span class="tg">' + esc(t) + '</span>').join('') + '</div>' : '') +
        (r.comment ? '<p class="rv-text">' + esc(r.comment) + '</p>' : '') +
        photoEl + actBtn +
      '</li>';
    }).join('');
    const mode = isOff
      ? '<p class="mode-note">' + svg('wifiOff') + 'Đang ngoại tuyến — đánh giá mới và ảnh từ máy chủ sẽ tải khi có mạng.</p>'
      : RV.mode === 'api'
        ? '<p class="mode-note">' + svg('shield') + 'Đánh giá được lưu vào cơ sở dữ liệu riêng (SQLite)' + (Auth && Auth.user ? ' · đang đăng nhập: <b>' + esc(Auth.user.displayName) + '</b>' : ' · đăng nhập để gửi đánh giá') + '.</p>'
        : RV.mode === 'local'
          ? '<p class="mode-note">' + svg('info') + (RV.error ? esc(RV.error) : 'Bản chạy thử: đánh giá lưu trên máy này (chạy `node server.js` để lưu vào SQLite riêng).') + '</p>'
          : '';
    const writeBtn = can.ok
      ? '<button type="button" class="btn btn-ghost btn-sm" data-act="write">' + svg('star') + 'Viết đánh giá</button>'
      : can.needLogin
        ? '<button type="button" class="btn btn-ghost btn-sm" data-act="write">' + svg('user') + 'Đăng nhập để đánh giá</button>'
        : '<span class="muted sm">Hôm nay bạn đã đánh giá</span>';
    return '<div class="block" id="reviews"><div class="block-title">Đánh giá cộng đồng Bách Khoa</div>' +
      '<div class="rv-head">' +
        (s.count
          ? '<div class="rv-score"><b>' + fmtAvg(s.avg) + '</b>' + starsHTML(s.avg, true) + '<small>' + s.count + ' đánh giá</small></div>'
          : '<div class="rv-score is-empty">Chưa có đánh giá — hãy là người đầu tiên.</div>') +
        writeBtn +
      '</div>' + mode +
      (items ? '<ul class="rv-list">' + items + '</ul>' : '') +
      (all.length > shown.length ? '<button type="button" class="btn btn-ghost btn-sm more" data-act="more">Xem thêm ' + (all.length - shown.length) + ' đánh giá</button>' : '') +
    '</div>';
  }

  /* ── Đánh giá & thông tin lấy từ Google Places API ── */
  const googleState = new Map();
  function googleReviewsHTML(p) {
    if (p.id === '__here' || p.id === 'my-dorm') return '';
    const st = googleState.get(p.id);
    const searchUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.name + ' Đại học Bách khoa Hà Nội');
    if (!st || st.loading) {
      return '<div class="block" id="google-reviews"><div class="block-title">Đánh giá từ Google Maps</div>' +
        '<div class="google-box"><div class="skeleton" style="width:65%"></div><div class="skeleton" style="width:90%;margin-top:8px"></div></div></div>';
    }
    if (!st.configured) {
      return '<div class="block" id="google-reviews"><div class="block-title">Đánh giá từ Google Maps</div>' +
        '<div class="google-box">' +
          '<p class="mode-note" style="margin:0">' + svg('info') + esc(st.message || 'Chưa cấu hình GOOGLE_MAPS_API_KEY trong file .env.') + '</p>' +
          '<a class="btn btn-ghost btn-sm google-link" href="' + esc(st.googleMapsSearchUrl || searchUrl) + '" target="_blank" rel="noopener">' + svg('external') + 'Mở xem đánh giá trên Google Maps</a>' +
        '</div></div>';
    }
    if (st.error) {
      return '<div class="block" id="google-reviews"><div class="block-title">Đánh giá từ Google Maps</div>' +
        '<div class="google-box">' +
          '<p class="mode-note" style="margin:0">' + svg('warn') + esc(st.error) + '</p>' +
          '<div class="google-actions">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-act="refresh-google">' + svg('refresh') + 'Thử lại</button>' +
            '<a class="btn btn-ghost btn-sm" href="' + esc(st.googleMapsSearchUrl || searchUrl) + '" target="_blank" rel="noopener">' + svg('external') + 'Google Maps</a>' +
          '</div>' +
        '</div></div>';
    }
    const d = st.data || {};
    if (!d.found) {
      return '<div class="block" id="google-reviews"><div class="block-title">Đánh giá từ Google Maps</div>' +
        '<div class="google-box"><p class="mode-note" style="margin:0">' + svg('info') + 'Google Maps chưa có hồ sơ khớp trực tiếp địa điểm này.</p>' +
          '<a class="btn btn-ghost btn-sm google-link" href="' + esc(d.googleMapsUri || searchUrl) + '" target="_blank" rel="noopener">' + svg('external') + 'Tìm trên Google Maps</a></div></div>';
    }
    const revs = (d.reviews || []).map((rv) =>
      '<li class="google-rv">' +
        '<div class="rv-top">' + starsHTML(rv.rating || 5) + '<span class="rv-meta">' + esc(rv.author) + (rv.relativeTime ? ' · ' + esc(rv.relativeTime) : '') + '</span></div>' +
        (rv.text ? '<p class="rv-text">' + esc(rv.text) + '</p>' : '') +
      '</li>').join('');
    return '<div class="block" id="google-reviews">' +
      '<div class="block-title">Đánh giá từ Google Maps</div>' +
      '<div class="google-box">' +
        '<div class="google-head">' +
          (d.rating != null
            ? '<div class="rv-score"><b>' + fmtAvg(d.rating) + '</b>' + starsHTML(d.rating, true) + '<small>' + (d.userRatingCount || 0).toLocaleString('vi-VN') + ' lượt trên Google</small></div>'
            : '<div class="rv-score is-empty">Chưa có điểm trên Google Maps</div>') +
          '<button type="button" class="icon-btn ghost sm-ic" data-act="refresh-google" title="Tải lại từ Google API" aria-label="Tải lại từ Google API">' + svg('refresh') + '</button>' +
        '</div>' +
        (d.address ? '<p class="google-addr">' + esc(d.address) + (d.openNow != null ? ' · <b class="' + (d.openNow ? 'ok' : 'bad') + '">' + (d.openNow ? 'Google báo đang mở' : 'Google báo đang đóng') + '</b>' : '') + '</p>' : '') +
        (revs ? '<ul class="rv-list">' + revs + '</ul>' : '<p class="mode-note">Google chưa trả về bình luận chi tiết cho địa điểm này.</p>') +
        '<a class="btn btn-ghost btn-sm google-link" href="' + esc(d.googleMapsUri || searchUrl) + '" target="_blank" rel="noopener">' + svg('external') + 'Xem đầy đủ trên Google Maps</a>' +
      '</div></div>';
  }

  async function loadGooglePlace(p, forceRefresh) {
    if (!p || p.id === '__here' || p.id === 'my-dorm') return;
    if (!forceRefresh && googleState.has(p.id) && !googleState.get(p.id).loading) return;
    googleState.set(p.id, { loading: true });
    const res = await RV.getGooglePlace(p, forceRefresh);
    googleState.set(p.id, res || { configured: false });
    if (state.selected === p.id) {
      const box = $('#google-reviews', els.viewDetail);
      if (box) box.outerHTML = googleReviewsHTML(p);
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
      '<span class="tag' + (state.needs.has(n) ? ' is-on' : '') + '" style="--c:' + needById[n].color + '">' + svg(needById[n].icon) + esc(needById[n].label) + '</span>').join('');
    const segW = (v) => 'flex:' + Math.max(v, 0.0001) + ' 1 0';
    const bar = r.walk === 0
      ? '<div class="timebar"><div class="seg seg-rest" style="flex:1"><b>' + T + '\'</b>nghỉ tại chỗ</div></div>'
      : '<div class="timebar">' +
          '<div class="seg seg-walk" style="' + segW(r.go) + '"><b>' + r.go + '\'</b>đi</div>' +
          '<div class="seg seg-rest' + (fits ? '' : ' is-bad') + '" style="' + segW(Math.max(rest, 0)) + '"><b>' + Math.max(rest, 0) + '\'</b>nghỉ</div>' +
          (r.back ? '<div class="seg seg-walk" style="' + segW(r.back) + '"><b>' + r.back + '\'</b>' + (nx ? 'về lớp' : 'về') + '</div>' : '') +
        '</div>';
    const timeline = r.walk === 0 ? '' :
      '<dl class="timeline">' +
        '<dt>' + fmtClock(now) + '</dt><dd>Rời ' + esc(o.short) + '</dd>' +
        '<dt>' + fmtClock(addMin(now, r.go)) + '</dt><dd>Tới ' + esc(p.short || p.name) + '</dd>' +
        (r.back ? '<dt>' + fmtClock(addMin(now, T - r.back)) + '</dt><dd>Rời đi để kịp ' + (nx ? 'vào lớp' : 'quay lại') + '</dd>' : '') +
        '<dt>' + fmtClock(addMin(now, T)) + '</dt><dd>' + (nx ? 'Vào lớp ' : 'Về lại ') + esc(backTo) + ' (hết ' + T + '\')</dd>' +
      '</dl>';
    const warn = fits ? '' :
      '<div class="note is-warn block"><i>' + svg('warn') + '</i><div>Với ' + T + ' phút rảnh, nơi này không đảm bảo nghỉ ≥ ½ thời gian (đi + về ' + r.walk + '\'' +
        (!r.fits && r.walk <= T / 2 ? ', hoặc không hợp với thời gian ngắn' : '') + ').</div></div>';
    const closed = r.os.open === false
      ? '<div class="note is-warn block"><i>' + svg('clock') + '</i><div>' + esc(r.os.text) + '. Xem Plan B bên dưới.</div></div>' : '';
    return '' +
      '<div class="detail-top">' +
        '<button type="button" class="back" data-act="back">' + svg('back') + 'Danh sách</button>' +
      '</div>' +
      '<div class="hero" style="--c:' + k.color + '">' +
        '<span class="pin">' + svg(k.icon) + '</span>' +
        '<div><h3>' + esc(p.name) + '</h3><p>' + esc(k.label) + (r.m && !isHere ? ' · đi bộ ' + fmtDist(r.m) + ' (' + (r.realWalk ? '' : '≈ ') + r.go + '\')' : '') + '</p></div>' +
      '</div>' +
      '<div class="tags">' + ratingBadge(p) + tags + '</div>' +
      closed + warn +
      crowdHTML(p) +
      '<div class="block"><div class="block-title">Thời gian ' + T + ' phút của bạn</div>' + bar + timeline + '</div>' +
      '<div class="block"><div class="block-title">Giới thiệu</div><p class="desc">' + esc(p.desc || '') + '</p></div>' +
      (p.tip ? '<div class="note block"><i>' + svg('bulb') + '</i><div>' + esc(p.tip) + '</div></div>' : '') +
      infoHTML(p, r.inf, r.os) +
      planBHTML(p, r.os) +
      '<div id="routeBox"></div>' +
      reviewsHTML(p) +
      googleReviewsHTML(p) +
      (isHere && r.walk === 0 ? '' :
        '<div class="actions">' +
          '<button type="button" class="btn btn-primary" data-act="route">' + svg('nav') + 'Chỉ đường</button>' +
          '<button type="button" class="btn btn-ghost" data-act="focus" aria-label="Xem trên bản đồ" title="Xem trên bản đồ">' + svg('pin') + '</button>' +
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

    els.routeChipMain.innerHTML = svg('route') + '<span><b>' + esc(state.route.name) + '</b> · ' + fmtDist(legs[0].meters) + ' · ' + go + '\' đi bộ</span>';
    els.routeChip.hidden = false;
    if (isMobile()) setSheet('peek');
    const all = legs.reduce((a, l) => a.concat(l.coords), []);
    setTimeout(() => fitVisible(L.latLngBounds(all), 18), isMobile() ? 120 : 0);
    rb(rbEl($('#routeBox', els.viewDetail), 'Tuyến đường'), rbEl(els.routeChip, state.route.name), rbMap('Tuyến đi bộ'));
    watchArrival();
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
    return '<details class="steps" data-k="' + k + '"' + (defaultOpen ? ' open' : '') + '><summary>' + title + ' (' + l.steps.length + ' bước)</summary><ol>' +
      l.steps.map((s) => '<li>' + esc(s.text) +
        (s.covered ? ' <span class="cov-tag">có mái che</span>' : '') +
        (s.near ? ' <small>· gần ' + esc(s.near) + '</small>' : '') + '</li>').join('') +
      '<li>Tới nơi</li></ol></details>';
  }
  function renderRouteBox() {
    const box = $('#routeBox', els.viewDetail);
    if (!box) return;
    const R = state.route;
    if (!R || (state.selected && R.id !== state.selected)) { box.innerHTML = ''; return; }
    if (R.loading) {
      box.innerHTML = '<div class="route-box"><h4>' + svg('route') + 'Đang tìm đường đi bộ…</h4><div class="skeleton" style="width:60%;margin-top:8px"></div></div>';
      return;
    }
    const T = state.T, total = R.go + R.back, rest = T - total, ok = total <= T / 2;
    const l0 = R.legs[0], l1 = R.legs[1];
    const nx = getNext();
    const covM = Math.round((l0.coveredMeters || 0) + (l1 ? l1.coveredMeters || 0 : 0));
    box.innerHTML =
      '<div class="route-box">' +
        '<h4>' + svg('route') + SRC_LABEL[l0.src] + '</h4>' +
        '<div class="route-big">Tổng ' + total + ' phút đi bộ <small>· chặng đi ' + fmtDist(l0.meters) + ' (' + R.go + '\')</small></div>' +
        (l1 ? '<div class="route-leg">' + svg('flag') + 'Chặng về lớp ' + esc(nx ? nx.label : '') + ': ' + fmtDist(l1.meters) + ' · ' + R.back + ' phút</div>' : '') +
        (covM >= 20 ? '<div class="route-leg">' + svg('shield') + 'Có ~' + fmtDist(covM) + ' đoạn đi dưới mái che</div>' : '') +
        stepsHTML(l0, 'go', 'Các bước đi chính', true) +
        (l1 ? stepsHTML(l1, 'back', 'Đường tới lớp tiếp theo', false) : '') +
        '<div class="note ' + (ok ? 'is-ok' : 'is-warn') + '"><i>' + svg(ok ? 'check' : 'warn') + '</i><div>' +
          (ok ? 'Đi + về ' + total + '\' — bạn vẫn nghỉ được ' + rest + '\' (≥ ½ thời gian).'
              : 'Theo tuyến thực tế, đi + về mất ' + total + '\' — chỉ còn nghỉ ' + Math.max(rest, 0) + '\' (< ½ thời gian). Cân nhắc chọn nơi gần hơn.') +
        '</div></div>' +
        '<div style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" data-act="clear-route">' + svg('x') + 'Xóa chỉ đường</button></div>' +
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
      '<div class="ask-txt"><b>Bạn đã tới ' + esc(p.short || p.name) + '?</b><span>Chỗ này giờ đông không?</span></div>' +
      '<div class="ask-btns">' + [1, 2, 3].map((l) => '<button type="button" class="chip lv-' + l + '" data-level="' + l + '">' + CROWD_LABEL[l] + '</button>').join('') +
      '<button type="button" class="ask-x" data-level="0" aria-label="Đóng">' + svg('x') + '</button></div>';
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
      toast('Cảm ơn bạn! Đã báo “' + CROWD_LABEL[level] + '” cho mọi người.');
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
    openModal('<img class="lightbox-img" src="' + esc(src) + '" alt="Ảnh đánh giá">' +
      '<button type="button" class="lightbox-x" data-act="close" aria-label="Đóng">' + svg('x') + '</button>', 'is-photo');
  }

  function syncAuthBtn() {
    if (!els.btnAuth || !Auth) return;
    const u = Auth.user;
    if (u) {
      els.btnAuth.classList.add('is-in');
      els.btnAuth.innerHTML = '<span class="auth-av">' + esc(Auth.initials(u.displayName)) + '</span><span>' + esc(u.displayName) + '</span>';
      els.btnAuth.title = 'Tài khoản: ' + u.displayName + ' (' + u.email + ')';
    } else {
      els.btnAuth.classList.remove('is-in');
      els.btnAuth.innerHTML = svg('user') + '<span>Đăng nhập</span>';
      els.btnAuth.title = 'Đăng nhập / Đăng ký để gửi đánh giá';
    }
  }

  function openAuthModal(tab, onSuccess) {
    if (!Auth) return;
    if (Auth.user && !onSuccess) {
      const u = Auth.user;
      openModal(
        '<div class="rv-form auth-profile">' +
          '<div class="rv-form-head"><h3>Tài khoản của bạn</h3>' +
            '<button type="button" class="icon-btn ghost" data-act="close" aria-label="Đóng">' + svg('x') + '</button></div>' +
          '<div class="auth-card">' +
            '<span class="auth-av is-lg">' + esc(Auth.initials(u.displayName)) + '</span>' +
            '<div><b>' + esc(u.displayName) + '</b><small>' + esc(u.email) + '</small>' +
            '<span class="auth-db-tag">' + (Auth.mode === 'api' ? 'Đã lưu trong SQLite riêng' : 'Tài khoản chạy thử trên máy') + '</span></div>' +
          '</div>' +
          '<div class="form-actions">' +
            '<button type="button" class="btn btn-ghost" data-act="close">Đóng</button>' +
            '<button type="button" class="btn btn-primary" id="btnLogout">' + svg('logout') + 'Đăng xuất</button>' +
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
          '<div class="rv-form-head"><h3>' + (mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản') + '</h3>' +
            '<button type="button" class="icon-btn ghost" data-act="close" aria-label="Đóng">' + svg('x') + '</button></div>' +
          (onSuccess ? '<p class="mode-note" style="margin:0 0 10px">' + svg('info') + 'Đăng nhập để gửi đánh giá và lưu vào cơ sở dữ liệu riêng.</p>' : '') +
          '<div class="auth-tabs" role="tablist">' +
            '<button type="button" role="tab" class="auth-tab' + (mode === 'login' ? ' is-on' : '') + '" data-tab="login">Đăng nhập</button>' +
            '<button type="button" role="tab" class="auth-tab' + (mode === 'register' ? ' is-on' : '') + '" data-tab="register">Đăng ký</button>' +
          '</div>' +
          (mode === 'register'
            ? '<label class="form-label" for="authName">Tên hiển thị</label>' +
              '<input id="authName" class="inp" type="text" maxlength="40" autocomplete="name" placeholder="Vd: Nguyễn Văn A" required>' : '') +
          '<label class="form-label" for="authEmail">Email</label>' +
          '<input id="authEmail" class="inp" type="email" autocomplete="email" placeholder="tenban@sis.hust.edu.vn" required>' +
          '<label class="form-label" for="authPass">Mật khẩu</label>' +
          '<input id="authPass" class="inp" type="password" minlength="6" autocomplete="' + (mode === 'login' ? 'current-password' : 'new-password') + '" placeholder="Tối thiểu 6 ký tự" required>' +
          '<p class="form-err" hidden></p>' +
          '<div class="form-actions">' +
            '<button type="button" class="btn btn-ghost" data-act="close">Hủy</button>' +
            '<button type="submit" class="btn btn-primary">' + (mode === 'login' ? 'Đăng nhập' : 'Đăng ký') + '</button>' +
          '</div>' +
          '<p class="form-foot">' + (Auth.mode === 'api' ? 'Tài khoản & đánh giá được lưu bảo mật trong cơ sở dữ liệu SQLite riêng.' : 'Đang mở web tĩnh: tài khoản tạm lưu trên trình duyệt (chạy `node server.js` để dùng SQLite riêng).') + '</p>' +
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
        submit.textContent = mode === 'login' ? 'Đang đăng nhập…' : 'Đang tạo…';
        try {
          const u = mode === 'login' ? await Auth.login(email, pass) : await Auth.register(name, email, pass);
          closeModal();
          toast('Xin chào, ' + u.displayName + '!');
          if (onSuccess) onSuccess(u);
        } catch (ex) {
          err.textContent = ex.message || 'Không thực hiện được.';
          err.hidden = false;
          submit.disabled = false;
          submit.textContent = mode === 'login' ? 'Đăng nhập' : 'Đăng ký';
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
        '<div class="rv-form-head"><h3>Đánh giá ' + esc(p.short || p.name) + '</h3>' +
          '<button type="button" class="icon-btn ghost" data-act="close" aria-label="Đóng">' + svg('x') + '</button></div>' +
        '<div class="star-pick" role="radiogroup" aria-label="Số sao">' +
          [1, 2, 3, 4, 5].map((i) => '<button type="button" role="radio" aria-checked="false" data-star="' + i + '" aria-label="' + i + ' sao">★</button>').join('') +
          '<span class="star-txt">Chạm để chấm điểm</span></div>' +
        '<div class="form-label">Lúc này ở đây thế nào?</div>' +
        '<div class="chips" data-group="crowd">' + [1, 2, 3].map((l) => '<button type="button" class="chip lv-' + l + '" data-crowd="' + l + '">' + CROWD_LABEL[l] + '</button>').join('') + '</div>' +
        '<div class="form-label">Điểm nổi bật</div>' +
        '<div class="chips" data-group="tags">' + RV.TAGS.map((t) => '<button type="button" class="chip" data-tag="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>' +
        '<div class="form-label">Nhận xét <small>(không bắt buộc)</small></div>' +
        '<textarea class="ta" maxlength="' + RV.MAX_COMMENT + '" rows="3" placeholder="Chỗ ngồi, ổ điện, giá, có hợp để chợp mắt không…"></textarea>' +
        '<div class="ta-count"><span>0</span>/' + RV.MAX_COMMENT + '</div>' +
        '<div class="photo-pick">' +
          '<label class="btn btn-ghost btn-sm">' + svg('camera') + '<span>Chụp ảnh</span><input type="file" accept="image/*" capture="environment" data-pick="cam" hidden></label>' +
          '<label class="btn btn-ghost btn-sm">' + svg('camera') + '<span>Chọn ảnh</span><input type="file" accept="image/*" data-pick="gal" hidden></label>' +
          '<div class="photo-prev" hidden><img alt="Ảnh xem trước"><span class="photo-meta"></span><button type="button" class="photo-x" aria-label="Bỏ ảnh">' + svg('x') + '</button></div>' +
        '</div>' +
        '<div class="progress" hidden><span></span></div>' +
        '<p class="form-err" hidden></p>' +
        '<div class="form-actions">' +
          '<button type="button" class="btn btn-ghost" data-act="close">Hủy</button>' +
          '<button type="submit" class="btn btn-primary" disabled>Đăng</button>' +
        '</div>' +
        '<p class="form-foot">' + (Auth && Auth.user ? 'Đăng với tên <b>' + esc(Auth.user.displayName) + '</b>. ' : 'Đăng ẩn danh. ') +
          (RV.mode === 'api' ? 'Lưu trực tiếp vào cơ sở dữ liệu SQLite riêng.' : RV.mode === 'local' ? 'Bản chạy thử: đánh giá chỉ lưu trên máy này.' : 'Mọi người sẽ thấy đánh giá này.') + '</p>' +
      '</form>', 'is-form', () => { if (f.url) URL.revokeObjectURL(f.url); });

    const form = $('.rv-form', els.modalCard);
    const submit = $('[type="submit"]', form), err = $('.form-err', form);
    const ta = $('.ta', form), cnt = $('.ta-count span', form);
    const prog = $('.progress', form), bar = $('.progress span', form);
    const prev = $('.photo-prev', form), img = $('img', prev), meta = $('.photo-meta', prev), inputs = $$('input[type="file"]', form);
    const STAR_TXT = ['', 'Tệ', 'Chưa ổn', 'Tạm được', 'Tốt', 'Rất tốt'];
    const showErr = (m) => { err.textContent = m || ''; err.hidden = !m; };
    const sync = () => {
      $$('[data-star]', form).forEach((b) => {
        const on = Number(b.dataset.star) <= f.rating;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(Number(b.dataset.star) === f.rating));
      });
      $('.star-txt', form).textContent = f.rating ? STAR_TXT[f.rating] : 'Chạm để chấm điểm';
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
      meta.textContent = 'Đang nén…';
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
      submit.textContent = 'Đang đăng…';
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
        submit.textContent = 'Đăng';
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
  function applySheet() {
    const root = document.documentElement;
    if (!isMobile()) {
      els.panel.style.height = '';
      root.style.setProperty('--sheet-h', '0px');
      return;
    }
    const h = panelMin ? 0 : sheetHeights()[sheet.state];
    if (!panelMin) els.panel.style.height = h + 'px';
    root.style.setProperty('--sheet-h', h + 'px');
  }
  function setSheet(s) {
    sheet.state = s;
    els.panel.dataset.sheet = s;
    if (s === 'peek') els.scroll.scrollTop = 0;
    applySheet();
  }
  function minimizePanel() {
    panelMin = true;
    els.panel.classList.add('is-min');
    els.fab.hidden = false;
    applySheet();
    rb(rbEl(els.fab, 'Tìm chỗ nghỉ'));
  }
  function restorePanel() {
    panelMin = false;
    els.panel.classList.remove('is-min');
    els.fab.hidden = true;
    if (isMobile() && sheet.state === 'peek' && state.selected) sheet.state = 'half';
    applySheet();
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
    drag = { y0: e.clientY, h0: els.panel.getBoundingClientRect().height, t0: performance.now(), moved: false };
    els.panel.classList.add('is-dragging');
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
  }
  function dragMove(e) {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    if (Math.abs(dy) > 5) drag.moved = true;
    const h = clamp(drag.h0 - dy, 60, innerHeight - 40);
    els.panel.style.height = h + 'px';
    document.documentElement.style.setProperty('--sheet-h', h + 'px');
  }
  function dragEnd(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    els.panel.classList.remove('is-dragging');
    const order = ['peek', 'half', 'full'];
    if (!d.moved) { userSetSheet(order[(order.indexOf(sheet.state) + 1) % 3]); return; }
    const dy = e.clientY - d.y0;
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
  function setCustomOrigin(lat, lng, src, quiet) {
    const far = distM({ lat, lng }, D.center);
    if (far > 3000) {
      toast('Bạn đang cách Bách Khoa ' + fmtDist(far) + ' — ngoài phạm vi, tạm dùng ' + getOrigin().short + '.', 4500);
      return false;
    }
    const near = nearestNamed(lat, lng);
    const base = src === 'gps' ? 'Vị trí hiện tại' : 'Điểm đã chọn';
    state.custom = {
      lat, lng,
      label: near ? base + ' · gần ' + (near.short || near.name) : base,
      short: near ? 'gần ' + (near.short || near.name) : (src === 'gps' ? 'vị trí hiện tại' : 'điểm đã chọn'),
    };
    state.gps = src === 'gps';
    state.originId = 'custom';
    buildOriginSelect();
    if (quiet) {
      clearRoute();
      render(true);
      panToVisible([lat, lng], Math.max(map.getZoom(), 17), mapShown ? undefined : false);
    } else {
      onChange('origin');
      panToVisible([lat, lng], Math.max(map.getZoom(), 17));
    }
    return true;
  }

  function locateOnStart() {
    if (!navigator.geolocation) return;
    toast('Đang xác định vị trí của bạn…', 8000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (setCustomOrigin(pos.coords.latitude, pos.coords.longitude, 'gps', !introDone)) {
          toast('Đã dùng vị trí hiện tại của bạn (' + state.custom.short + ').');
        }
      },
      (err) => {
        const using = 'đang dùng ' + getOrigin().short + '. Bạn có thể chọn tòa trong danh sách hoặc chạm bản đồ.';
        toast(err.code === 1 ? 'Chưa được phép truy cập vị trí — ' + using : 'Không lấy được vị trí — ' + using, 5000);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  function buildOriginSelect() {
    let html = '';
    if (state.custom) html += '<optgroup label="Vị trí tùy chọn"><option value="custom">' + esc(state.custom.label) + '</option></optgroup>';
    for (const g of D.originGroups) {
      html += '<optgroup label="' + esc(g.label) + '">' + g.ids.map((id) => {
        const p = placeById.get(id) || dormById.get(id);
        return p ? '<option value="' + esc(id) + '">' + esc(p.name) + '</option>' : '';
      }).join('') + '</optgroup>';
    }
    els.where.innerHTML = html;
    els.where.value = state.originId;
  }
  // lớp tiếp theo: các tòa học / không gian trong trường (không gồm KTX)
  const NEXT_GROUPS = D.originGroups.filter((g) => !g.ids.some((id) => dormById.has(id)));
  const NEXT_IDS = NEXT_GROUPS.flatMap((g) => g.ids).filter((id) => placeById.has(id));
  function buildNextSelect() {
    els.next.innerHTML = '<option value="">Quay lại chỗ cũ</option>' + NEXT_GROUPS.map((g) =>
      '<optgroup label="' + esc(g.label) + '">' + g.ids.filter((id) => placeById.has(id)).map((id) =>
        '<option value="' + esc(id) + '">' + esc(placeById.get(id).name) + '</option>').join('') + '</optgroup>').join('');
    els.next.value = state.nextId;
    els.room.value = state.room;
    els.nextHint.textContent = state.nextId
      ? 'Đã tính cả đường từ chỗ nghỉ tới lớp ' + getNext().label + '.'
      : 'Chọn tòa của tiết sau để tính cả đường về lớp. Hoặc gõ phòng, vd D9-301.';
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
        ? 'Đã tính cả đường từ chỗ nghỉ tới lớp ' + getNext().label + '.'
        : 'Chưa nhận ra tòa — chọn tòa trong danh sách bên cạnh.';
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
    if (state.inKtx) toast('Đã thêm lựa chọn về phòng KTX ' + dormById.get(state.ktxId).code + ' (nếu đủ thời gian).');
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
  els.list.addEventListener('mouseover', (e) => {
    const c = e.target.closest('.card');
    $$('.mk.is-hover').forEach((m) => m.classList.remove('is-hover'));
    if (c) { const el = mkEl(c.dataset.id); if (el) el.classList.add('is-hover'); }
  });
  els.list.addEventListener('mouseleave', () => $$('.mk.is-hover').forEach((m) => m.classList.remove('is-hover')));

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
      if (!confirm('Báo cáo đánh giá này là không phù hợp? Đánh giá có từ ' + RV.HIDE_AT + ' lượt báo cáo sẽ tự ẩn.')) return;
      try { await RV.flag(a.dataset.id, state.selected); toast('Đã báo cáo — đánh giá này đã được ẩn với bạn.'); }
      catch (ex) { toast(ex.message || 'Không gửi được báo cáo.', 4000); }
    }
    else if (act === 'delete-review') {
      if (!confirm('Xóa đánh giá này của bạn khỏi cơ sở dữ liệu?')) return;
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
    clearTimeout(autoOffT);
    els.swarm.classList.remove('is-fading');
    swarm.setEnabled(on);
    fullFx = on;
    store.set('swarm', on);
    syncSwarmBtn();
    if (!on) { revealEverything(); revealAllMarkers(false); }
    else {
      const waves = panelMin ? [[rbEl(els.fab, 'Tìm chỗ nghỉ', { delay: 0 })]] : rbPanelWaves();
      waves[0].push(rbEl(els.mapCtrl, null, { delay: 0 }), rbMap());
      rbWaves(waves);
      swarm.whenIdle(4000).then(() => runNodes(true));
    }
    toast(on ? 'Đã bật hiệu ứng Swarm.' : 'Đã tắt hiệu ứng Swarm.');
  });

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
    els.toast.textContent = msg;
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

  /* ── Mở màn ────────────────────────────────────────── */
  let mapShown = false;
  function revealMap(at, instant) {
    if (mapShown) return;
    mapShown = true;
    if (instant) {
      els.map.classList.remove('is-unbuilt');
      map.invalidateSize();
      return;
    }
    const c = at || visibleCenter();
    els.map.style.setProperty('--rx', c.x + 'px');
    els.map.style.setProperty('--ry', c.y + 'px');
    requestAnimationFrame(() => els.map.classList.add('is-built'));
    setTimeout(() => {
      els.map.classList.remove('is-unbuilt', 'is-built');
      map.invalidateSize();
    }, 1250);
  }
  function built(el) { el.classList.remove('is-unbuilt'); }
  function revealEverything(instant) {
    revealMap(null, instant);
    $$('.is-unbuilt').forEach((el) => { if (el !== els.map) built(el); });
  }

  let introDone = false, introStarted = false, autoOffT = 0;
  async function intro() {
    if (introStarted) return;
    introStarted = true;
    if (!swarm.enabled) {
      introDone = true;
      revealEverything(true);            // không có hiệu ứng: hiện ngay, không chờ
      revealAllMarkers(true);
      return;
    }
    const failsafe = setTimeout(revealEverything, 6500);
    const mc = visibleCenter();
    const mapTasks = [[-20, 8], [0, -16], [20, 8]].map(([dx, dy], k) => ({
      type: 'point', x: mc.x + dx, y: mc.y + dy, hold: 420, delay: k * 40, onArrive: () => revealMap(mc),
    }));
    const childTasks = [els.head, els.fTime, els.fNeeds, els.fWhere, els.fResults].map((el) => ({
      type: 'box', el, label: el.dataset.build, clipEl: els.panel, delay: 220, onDone: () => built(el),
    }));
    await swarm.build([
      mapTasks.concat([
        { type: 'box', el: els.panel, label: 'Bảng tìm kiếm', onDone: () => built(els.panel) },
        { type: 'box', el: els.mapCtrl, label: 'Điều khiển', onDone: () => built(els.mapCtrl) },
      ]),
      childTasks,
    ]);
    clearTimeout(failsafe);
    revealEverything();
    introDone = true;
    store.set('introSeen', true);
    setTimeout(async () => {
      await runNodes(true);
      if (autoIntro && !fullFx) {
        // lần đầu trên máy tính: xem xong đoạn mở màn thì bầy con trỏ tự rút đi
        autoOffT = setTimeout(() => {
          els.swarm.classList.add('is-fading');
          autoOffT = setTimeout(() => {
            swarm.setEnabled(false);
            els.swarm.classList.remove('is-fading');
            revealAllMarkers(false);
            syncSwarmBtn();
          }, 450);
        }, 4200);
      }
    }, 250);
  }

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
  if (swarm.enabled) {
    requestAnimationFrame(() => setTimeout(intro, 150));
    // tab mở ở chế độ nền (chưa vẽ khung hình nào): bỏ đoạn mở màn, hiện giao diện ngay
    setTimeout(() => {
      if (introStarted) return;
      if (!fullFx) { swarm.setEnabled(false); syncSwarmBtn(); }
      intro();
    }, 1500);
  } else intro();
  locateOnStart();
})();
