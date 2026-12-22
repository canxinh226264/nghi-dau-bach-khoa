/* Chỉ đường đi bộ trong khu vực Bách Khoa (chức năng ①).
 * Dùng mạng đường js/paths.js (tạo từ OpenStreetMap bằng tools/build_paths.py) và thuật toán Dijkstra,
 * nên chạy ngay trên máy, không cần gọi dịch vụ ngoài — mạng yếu vẫn chỉ đường được.
 * paths.js chỉ được tải khi người dùng bấm "Chỉ đường" lần đầu (để mở trang nhanh hơn).
 */
window.Router = (function () {
  'use strict';

  const SRC = 'js/paths.js';
  const LABEL = { f: 'lối đi bộ', s: 'bậc thang', v: 'đường nội bộ', r: 'ngõ', m: 'vỉa hè' };
  let G = null, loading = null;

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error('Không tải được ' + src));
      document.head.appendChild(s);
    });
  }

  /** chuẩn bị đồ thị: tọa độ phẳng (mét) quanh vĩ độ trường để tính khoảng cách nhanh */
  function build(P) {
    const lat0 = 21.005 * Math.PI / 180;
    const KX = 111320 * Math.cos(lat0), KY = 110574;
    const xy = P.nodes.map(([lat, lng]) => [lng * KX, lat * KY]);
    const adj = new Map();
    const edges = P.edges.map(([a, b, ni, kind, , mid, cov]) => {
      const poly = [a].concat(mid, [b]);
      const cum = [0];
      for (let i = 1; i < poly.length; i++) {
        const p = xy[poly[i - 1]], q = xy[poly[i]];
        cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
      }
      const e = { a, b, poly, cum, len: cum[cum.length - 1], name: P.names[ni] || '', kind, covered: !!cov };
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push(e);
      adj.get(b).push(e);
      return e;
    });
    const [s, w, n, e] = P.bbox;
    return { P, xy, KX, KY, adj, edges, bbox: { s, w, n, e } };
  }

  function ready() {
    if (G) return Promise.resolve(G);
    if (!loading) {
      loading = (window.HUST_PATHS ? Promise.resolve() : loadScript(SRC))
        .then(() => { G = build(window.HUST_PATHS); return G; })
        .catch((err) => { loading = null; throw err; });
    }
    return loading;
  }

  /** điểm có nằm trong vùng có dữ liệu đường đi (lùi vào 60 m cho chắc) */
  function inArea(ll) {
    const B = window.HUST_PATHS ? window.HUST_PATHS.bbox : [20.9995, 105.8385, 21.0095, 105.8505];
    const m = 0.00055;
    return ll.lat > B[0] + m && ll.lat < B[2] - m && ll.lng > B[1] + m && ll.lng < B[3] - m;
  }

  const toXY = (ll) => [ll.lng * G.KX, ll.lat * G.KY];
  const toLL = (p) => [p[1] / G.KY, p[0] / G.KX];

  /** các điểm bám trên mạng đường quanh `ll`: [{ e, off (m tính từ đầu a), pt [x,y], d }], gần nhất trước.
   *  Lấy nhiều lối đi lân cận (không chỉ lối gần nhất) để tòa nhà nằm giữa hai lối đi không bị đi vòng ngược. */
  function snaps(ll) {
    const p = toXY(ll);
    const out = [];
    for (const e of G.edges) {
      let best = null;
      for (let i = 1; i < e.poly.length; i++) {
        const A = G.xy[e.poly[i - 1]], B = G.xy[e.poly[i]];
        const dx = B[0] - A[0], dy = B[1] - A[1];
        const L2 = dx * dx + dy * dy;
        const t = L2 ? Math.max(0, Math.min(1, ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / L2)) : 0;
        const q = [A[0] + t * dx, A[1] + t * dy];
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (!best || d < best.d) best = { e, pt: q, d, off: e.cum[i - 1] + t * (e.cum[i] - e.cum[i - 1]) };
      }
      if (best && best.d <= 250) out.push(best);
    }
    out.sort((a, b) => a.d - b.d);
    if (!out.length) return out;
    const lim = Math.min(250, out[0].d + 40);
    return out.filter((c) => c.d <= lim).slice(0, 10);
  }

  /** đoạn hình học của cạnh e từ vị trí off1 tới off2 (m), theo đúng chiều */
  function slice(e, o1, o2) {
    const out = [];
    const at = (o) => {
      let i = 1;
      while (i < e.cum.length - 1 && e.cum[i] < o) i++;
      const A = G.xy[e.poly[i - 1]], B = G.xy[e.poly[i]];
      const seg = e.cum[i] - e.cum[i - 1] || 1;
      const t = Math.max(0, Math.min(1, (o - e.cum[i - 1]) / seg));
      return { i, p: [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])] };
    };
    const s = at(o1), t = at(o2);
    out.push(s.p);
    if (o1 <= o2) for (let k = s.i; k < t.i; k++) out.push(G.xy[e.poly[k]]);
    else for (let k = s.i - 1; k >= t.i; k--) out.push(G.xy[e.poly[k]]);
    out.push(t.p);
    return out;
  }

  /* ── hàng đợi ưu tiên (binary heap) ── */
  function Heap() { this.a = []; }
  Heap.prototype.push = function (k, v) {
    const a = this.a; a.push([k, v]);
    let i = a.length - 1;
    while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; }
  };
  Heap.prototype.pop = function () {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  };

  /** Tìm đường từ `from` tới `to` ({lat,lng}).
   *  Đoạn từ điểm thật tới lối đi (đi xuyên sân / sảnh) cũng tính vào quãng đường, nên tuyến chọn lối đi hợp lý nhất.
   *  Trả về { coords: [[lat,lng]…], meters, parts: [{name, kind, len, pts:[[x,y]…]}] } hoặc null. */
  function route(from, to) {
    const SS = snaps(from), TT = snaps(to);
    if (!SS.length || !TT.length) return null;
    const parts = [];
    const push = (seg, name, kind, covered) => {
      let len = 0;
      for (let i = 1; i < seg.length; i++) len += Math.hypot(seg[i][0] - seg[i - 1][0], seg[i][1] - seg[i - 1][1]);
      if (len < 0.5) return;
      parts.push({ name, kind, covered: !!covered, len, pts: seg });
    };

    // cách 1: điểm đi và điểm đến bám trên cùng một cạnh
    let best = null;
    for (const S of SS) for (const T of TT) {
      if (S.e !== T.e) continue;
      const c = S.d + Math.abs(S.off - T.off) + T.d;
      if (!best || c < best.cost) best = { cost: c, direct: true, S, T };
    }

    // cách 2: Dijkstra nhiều nguồn — mỗi điểm bám nối tới 2 đầu cạnh của nó; đích nhận từ 2 đầu cạnh của mỗi điểm bám đích
    const dist = new Map(), prev = new Map(), h = new Heap();
    const seed = (node, d, S) => { if (!dist.has(node) || d < dist.get(node)) { dist.set(node, d); prev.set(node, { S }); h.push(d, node); } };
    for (const S of SS) { seed(S.e.a, S.d + S.off, S); seed(S.e.b, S.d + S.e.len - S.off, S); }
    const goal = new Map();
    const addGoal = (node, c, T) => { const g = goal.get(node); if (!g || c < g.c) goal.set(node, { c, T }); };
    for (const T of TT) { addGoal(T.e.a, T.d + T.off, T); addGoal(T.e.b, T.d + T.e.len - T.off, T); }
    const done = new Set();
    while (h.a.length) {
      const [d, u] = h.pop();
      if (done.has(u)) continue;
      done.add(u);
      if (best && d >= best.cost) break;
      const g = goal.get(u);
      if (g && (!best || d + g.c < best.cost)) best = { cost: d + g.c, end: u, T: g.T };
      for (const e of G.adj.get(u) || []) {
        const v = e.a === u ? e.b : e.a;
        const nd = d + e.len * (e.kind === 's' ? 1.3 : 1);   // bậc thang đi chậm hơn
        if (!dist.has(v) || nd < dist.get(v)) { dist.set(v, nd); prev.set(v, { u, e }); h.push(nd, v); }
      }
    }
    if (!best) return null;

    let S, T = best.T;
    if (best.direct) {
      S = best.S;
      push(slice(S.e, S.off, T.off), S.e.name, S.e.kind, S.e.covered);
    } else {
      const chain = [];
      let v = best.end;
      while (prev.get(v) && prev.get(v).e) { const pv = prev.get(v); chain.unshift({ e: pv.e, from: pv.u, to: v }); v = pv.u; }
      S = prev.get(v).S;
      push(slice(S.e, S.off, v === S.e.a ? 0 : S.e.len), S.e.name, S.e.kind, S.e.covered);
      for (const c of chain) push(c.from === c.e.a ? slice(c.e, 0, c.e.len) : slice(c.e, c.e.len, 0), c.e.name, c.e.kind, c.e.covered);
      push(slice(T.e, best.end === T.e.a ? 0 : T.e.len, T.off), T.e.name, T.e.kind, T.e.covered);
    }

    // nối điểm thật với điểm bám trên đường (tách riêng đoạn dẫn vào cửa để bản đồ vẽ nét đứt mảnh, không cắt ngang tòa nhà)
    const a0 = toXY(from), b0 = toXY(to);
    const accessStart = S.d > 3 ? [toLL(a0), toLL(S.pt)] : null;
    const accessEnd = T.d > 3 ? [toLL(T.pt), toLL(b0)] : null;

    const walkPts = [];
    let walkMeters = 0, effMeters = 0, coveredMeters = 0;
    for (const p of parts) {
      walkMeters += p.len;
      effMeters += p.len * (p.kind === 's' ? 1.3 : 1);
      if (p.covered) coveredMeters += p.len;
      for (const q of p.pts) {
        const last = walkPts[walkPts.length - 1];
        if (!last || Math.hypot(last[0] - q[0], last[1] - q[1]) > 0.3) walkPts.push(q);
      }
    }
    const accessM = (S.d > 3 ? S.d : 0) + (T.d > 3 ? T.d : 0);
    const meters = walkMeters + accessM;
    effMeters += accessM;
    const walkCoords = walkPts.map(toLL);
    const coords = (accessStart ? [accessStart[0]] : []).concat(walkCoords, accessEnd ? [accessEnd[1]] : []);
    return { coords, walkCoords, accessStart, accessEnd, meters, effMeters, coveredMeters, parts };
  }

  /** Chạy Dijkstra 1 lần từ `origin` để tính quãng đường đi bộ thật (m) tới TOÀN BỘ điểm trong khuôn viên (~1–2 ms).
   *  Giúp danh sách, chi tiết, quy tắc w ≤ T/2 và nút Chỉ đường hiển thị khớp 100% cùng một đường đi bộ! */
  function distancesFrom(origin, places) {
    const out = new Map();
    if (!G || !origin || !inArea(origin)) return out;
    const SS = snaps(origin);
    if (!SS.length) return out;

    const dist = new Map(), h = new Heap();
    const seed = (node, d) => { if (!dist.has(node) || d < dist.get(node)) { dist.set(node, d); h.push(d, node); } };
    for (const S of SS) { seed(S.e.a, S.d + S.off); seed(S.e.b, S.d + S.e.len - S.off); }
    const done = new Set();
    while (h.a.length) {
      const [d, u] = h.pop();
      if (done.has(u)) continue;
      done.add(u);
      for (const e of G.adj.get(u) || []) {
        const v = e.a === u ? e.b : e.a;
        const nd = d + e.len * (e.kind === 's' ? 1.3 : 1);
        if (!dist.has(v) || nd < dist.get(v)) { dist.set(v, nd); h.push(nd, v); }
      }
    }

    const ox = toXY(origin);
    for (const p of places) {
      if (!p || !inArea(p)) continue;
      const px = toXY(p);
      const straight = Math.hypot(px[0] - ox[0], px[1] - ox[1]);
      if (straight < 25) { out.set(p.id, { meters: straight, effMeters: straight }); continue; }
      const TT = snaps(p);
      if (!TT.length) continue;
      let best = Infinity;
      for (const S of SS) for (const T of TT) {
        if (S.e !== T.e) continue;
        const c = S.d + Math.abs(S.off - T.off) + T.d;
        if (c < best) best = c;
      }
      for (const T of TT) {
        const da = dist.get(T.e.a), db = dist.get(T.e.b);
        if (da != null) { const c = da + T.off + T.d; if (c < best) best = c; }
        if (db != null) { const c = db + (T.e.len - T.off) + T.d; if (c < best) best = c; }
      }
      if (Number.isFinite(best)) out.set(p.id, { meters: best, effMeters: best });
    }
    return out;
  }

  /** Quy đổi quãng đường đi bộ thật (m) sang số phút đi bộ thống nhất cho toàn bộ ứng dụng. */
  function walkMin(meters, effMeters, speed) {
    const m = Number(meters) || 0;
    if (m < 35) return 0;
    const eff = Number(effMeters) || m;
    return Math.max(1, Math.round(eff / (speed || 75)));
  }

  /** Tuyến kết hợp khi OSRM lỗi mạng và 1 điểm trong trường, 1 điểm ngoài trường:
   *  đi theo đường nội bộ ra điểm biên gần phía đích nhất + đường thẳng phần còn lại. */
  function routeHybrid(from, to, detour) {
    if (!G) return null;
    const fIn = inArea(from), tIn = inArea(to);
    if (fIn === tIn) return null;
    const outside = fIn ? to : from;
    const outXY = toXY(outside);
    let bestNode = null, bestD = Infinity;
    for (const v of G.adj.keys()) {
      const p = G.xy[v];
      const d = Math.hypot(p[0] - outXY[0], p[1] - outXY[1]);
      if (d < bestD) { bestD = d; bestNode = v; }
    }
    if (bestNode == null) return null;
    const edgeLL = toLL(G.xy[bestNode]);
    const boundary = { lat: edgeLL[0], lng: edgeLL[1] };
    const inner = fIn ? route(from, boundary) : route(boundary, to);
    if (!inner) return null;
    const extraM = bestD * (detour || 1.35);
    const coords = fIn ? inner.coords.concat([[to.lat, to.lng]]) : [[from.lat, from.lng]].concat(inner.coords);
    return { coords, meters: inner.meters + extraM, coveredMeters: inner.coveredMeters, parts: inner.parts, hybrid: true };
  }

  /* ── hướng dẫn từng bước ── */
  const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;   // 0 = bắc, 90 = đông
  function turnWord(d) {
    d = ((d + 540) % 360) - 180;
    const a = Math.abs(d);
    if (a < 35) return 'đi thẳng';
    if (a > 165) return 'quay đầu';
    if (a > 120) return d > 0 ? 'rẽ gắt phải' : 'rẽ gắt trái';
    return d > 0 ? 'rẽ phải' : 'rẽ trái';
  }

  /** hướng đi của một đoạn, đo trên ~15 m đầu / cuối để tránh nhiễu */
  function dir(pts, fromEnd) {
    if (pts.length < 2) return 0;
    if (fromEnd) {
      const b = pts[pts.length - 1];
      let k = pts.length - 2;
      while (k > 0 && Math.hypot(b[0] - pts[k][0], b[1] - pts[k][1]) < 15) k--;
      return bearing(pts[k], b);
    }
    const a = pts[0];
    let k = 1;
    while (k < pts.length - 1 && Math.hypot(pts[k][0] - a[0], pts[k][1] - a[1]) < 15) k++;
    return bearing(a, pts[k]);
  }

  /** Gộp các đoạn liền nhau cùng tên → các bước. landmarks: [{name, lat, lng}] để ghi "gần …". */
  function steps(r, landmarks) {
    if (!r) return [];
    const label = (p) => (p.name ? p.name : 'theo ' + LABEL[p.kind]);
    // 1) chia theo đoạn: cùng tên/loại đường và đi thẳng thì gộp; gặp ngã rẽ thì sang nhóm mới
    const straight = (g, h) => turnWord(dir(h.pts, false) - dir(g.pts, true)) === 'đi thẳng';
    const groups = [];
    for (const p of r.parts) {
      const g = groups[groups.length - 1];
      const n = { key: p.name || p.kind, name: p.name, kind: p.kind, covered: !!p.covered, len: p.len, pts: p.pts.slice() };
      if (g && straight(g, n) && (g.key === n.key || n.len < 12)) {
        g.len += n.len;
        g.covered = g.covered || n.covered;
        g.pts = g.pts.concat(n.pts.slice(1));
        continue;
      }
      groups.push(n);
    }
    // 2) nhóm quá ngắn (< 20 m): nối vào nhóm sau nếu đi thẳng tiếp, không thì vào nhóm trước;
    //    rồi gộp lại các nhóm kề nhau cùng đường mà đi thẳng
    const join = (i) => {
      const a = groups[i], b = groups[i + 1], main = a.len >= b.len ? a : b;
      groups.splice(i, 2, { key: main.key, name: main.name, kind: main.kind, covered: a.covered || b.covered, len: a.len + b.len, pts: a.pts.concat(b.pts.slice(1)) });
    };
    for (let guard = 0; guard < 200; guard++) {
      let i = groups.findIndex((g, k) => g.len < 20 && groups.length > 1 && (k > 0 || straight(g, groups[1])));
      if (i !== -1) { join(i < groups.length - 1 && straight(groups[i], groups[i + 1]) ? i : i - 1); continue; }
      i = groups.findIndex((g, k) => k > 0 && groups[k - 1].key === g.key && straight(groups[k - 1], g));
      if (i !== -1) { join(i - 1); continue; }
      break;
    }
    const near = (p) => {
      if (!landmarks) return '';
      const ll = toLL(p);
      let best = null, bd = 55;
      for (const L of landmarks) {
        const d = Math.hypot((L.lat - ll[0]) * G.KY, (L.lng - ll[1]) * G.KX);
        if (d < bd) { bd = d; best = L; }
      }
      return best ? best.name : '';
    };
    return groups.map((g, i) => {
      const m = Math.max(10, Math.round(g.len / 10) * 10);
      const lm = near(g.pts[0]);
      const how = g.name ? 'theo ' + g.name : label(g);
      const turn = i === 0 ? 'start' : turnWord(dir(g.pts, false) - dir(groups[i - 1].pts, true));
      const text = turn === 'start' ? 'Đi ' + m + ' m ' + how
        : turn === 'đi thẳng' ? 'Đi thẳng ' + m + ' m ' + how
        : turn.replace(/^./, (c) => c.toUpperCase()) + ', đi ' + m + ' m ' + how;
      return { text, near: lm, meters: g.len, turn, covered: !!g.covered };
    });
  }

  return { ready, inArea, route, routeHybrid, distancesFrom, walkMin, steps };
})();
