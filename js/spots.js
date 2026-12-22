/* Thông tin chi tiết của từng địa điểm (chức năng ②).
 *
 * Có 2 nguồn, luôn ghi rõ nguồn trên giao diện:
 *  1. window.HUST_SURVEY (js/survey.js): dữ liệu nhóm đi khảo sát thực tế — "Đã kiểm tra ngày …".
 *     Tạo từ file CSV khảo sát bằng tools/import_survey.py.
 *  2. Ước tính theo loại địa điểm (bảng KIND bên dưới) — chỉ dùng khi chưa khảo sát, hiện nhãn "Ước tính".
 *
 * Giá trị:
 *   cond   : free (miễn phí) · card (cần thẻ) · buy (phải mua đồ) · paid (mất phí vào) · own (phòng của bạn)
 *   outlet : none · few · some · many (ổ điện)
 *   seats  : none · few · some · many (chỗ ngồi)
 *   noise  : 1 yên tĩnh · 2 vừa · 3 ồn
 *   crowd  : 1 vắng · 2 vừa · 3 đông — theo khung sáng / trưa / chiều (chỉ có khi đã khảo sát)
 *   cost   : [thấp, cao] nghìn đồng; 0 = miễn phí
 */
window.HUST_SPOTS = (function () {
  'use strict';

  const D = window.HUST_DATA;
  const SURVEY = window.HUST_SURVEY || {};

  const KIND = {
    hall:    { cond: 'free', condText: 'Miễn phí · sảnh, hành lang, phòng học trống', outlet: 'few',  seats: 'some', noise: 2, cost: 0 },
    library: { cond: 'card', condText: 'Miễn phí · cần thẻ sinh viên / thẻ bạn đọc', outlet: 'some', seats: 'many', noise: 1, cost: 0 },
    hub:     { cond: 'free', condText: 'Miễn phí',                                   outlet: 'some', seats: 'some', noise: 2, cost: 0 },
    outdoor: { cond: 'free', condText: 'Miễn phí · ngoài trời',                      outlet: 'none', seats: 'some', noise: 2, cost: 0, outdoor: true },
    park:    { cond: 'free', condText: 'Miễn phí · ngoài trời',                      outlet: 'none', seats: 'some', noise: 1, cost: 0, outdoor: true },
    sport:   { cond: 'free', condText: 'Miễn phí · khu thể thao chung',              outlet: 'none', seats: 'few',  noise: 3, cost: 0, outdoor: true },
    cafe:    { cond: 'buy',  condText: 'Gọi ít nhất 1 đồ uống',                      outlet: 'some', seats: 'many', noise: 2, cost: [25, 60] },
    tea:     { cond: 'buy',  condText: 'Mua đồ uống',                                outlet: 'few',  seats: 'some', noise: 2, cost: [20, 45] },
    canteen: { cond: 'buy',  condText: 'Mua suất ăn / đồ uống',                      outlet: 'none', seats: 'many', noise: 3, cost: [25, 40] },
    food:    { cond: 'buy',  condText: 'Gọi món',                                    outlet: 'none', seats: 'some', noise: 3, cost: [30, 80] },
    store:   { cond: 'buy',  condText: 'Mua đồ mang đi · ít chỗ ngồi',               outlet: 'none', seats: 'few',  noise: 2, cost: [10, 30] },
    vending: { cond: 'buy',  condText: 'Mua nước tại máy',                           outlet: 'none', seats: 'few',  noise: 2, cost: [10, 20] },
    mall:    { cond: 'free', condText: 'Vào tự do · ăn uống tính tiền',              outlet: 'few',  seats: 'many', noise: 3, cost: 0 },
    dorm:    { cond: 'own',  condText: 'Phòng KTX của bạn',                          outlet: 'many', seats: 'some', noise: 1, cost: 0 },
    here:    { cond: 'free', condText: 'Ngay tại chỗ',                               outlet: 'few',  seats: 'some', noise: 2, cost: 0 },
  };
  // Những điều đã biết từ dữ liệu sẵn có của dự án (mô tả, ghi chú) — vẫn coi là chưa khảo sát.
  const KNOWN = {
    'be-boi':      { cond: 'paid', condText: 'Cần vé / thẻ bơi', cost: null, outdoor: false },
    'nha-thi-dau': { outdoor: false },
    'cv-thong-nhat': { cond: 'free', condText: 'Miễn phí · ngoài trời' },
  };

  const LABEL = {
    cond:   { free: 'Miễn phí', card: 'Cần thẻ', buy: 'Phải mua đồ', paid: 'Mất phí', own: 'Của bạn' },
    outlet: { none: 'Không có', few: 'Ít', some: 'Có', many: 'Nhiều' },
    seats:  { none: 'Không có', few: 'Ít', some: 'Vừa đủ', many: 'Nhiều' },
    noise:  { 1: 'Yên tĩnh', 2: 'Vừa phải', 3: 'Ồn' },
    crowd:  { 1: 'Vắng', 2: 'Vừa', 3: 'Đông' },
  };

  /** khung giờ: sáng (< 11:00) · trưa (11:00 – 13:30) · chiều (sau 13:30) */
  function slotOf(d) {
    const m = d.getHours() * 60 + d.getMinutes();
    return m < 660 ? 'morning' : m < 810 ? 'noon' : 'afternoon';
  }
  const SLOT_LABEL = { morning: 'buổi sáng', noon: 'buổi trưa', afternoon: 'buổi chiều' };

  /** "07:00 – 23:00", "07:30 – 11:30, 13:30 – 21:00", "Mở 24/7", "Mở cả ngày"
   *  → { always } | { ranges: [{ from, to }, …] } | null */
  const hoursCache = new Map();
  function parseHours(s) {
    if (!s) return null;
    if (!hoursCache.has(s)) hoursCache.set(s, parseHoursRaw(s));
    return hoursCache.get(s);
  }
  function parseHoursRaw(s) {
    if (/24\/7|cả ngày/i.test(s)) return { always: true };
    const ranges = [];
    const re = /(\d{1,2})[:h](\d{2})\s*[–\-—]\s*(\d{1,2})[:h](\d{2})/g;
    let m;
    while ((m = re.exec(String(s))) !== null) {
      ranges.push({ from: +m[1] * 60 + +m[2], to: +m[3] * 60 + +m[4] });
    }
    return ranges.length ? { ranges } : null;
  }
  const hhmm = (min) => String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');

  /** { open: true|false|null, text } — null khi chưa có giờ mở cửa. Hỗ trợ nhiều khung giờ (vd nghỉ trưa). */
  function openState(hours, at) {
    const h = parseHours(hours);
    if (!h) return { open: null, text: '' };
    if (h.always) return { open: true, text: 'Đang mở' };
    const d = at || new Date();
    const m = d.getHours() * 60 + d.getMinutes();
    for (const r of h.ranges) {
      const open = r.to > r.from ? m >= r.from && m < r.to : m >= r.from || m < r.to;
      if (open) {
        const left = (r.to - m + 1440) % 1440;
        return { open: true, text: left <= 30 ? 'Sắp đóng (' + hhmm(r.to) + ')' : 'Đang mở' };
      }
    }
    // Tìm khung giờ mở kế tiếp trong ngày (hoặc sáng hôm sau)
    const next = h.ranges.find((r) => r.from > m) || h.ranges[0];
    const isLunch = h.ranges.length > 1 && m >= h.ranges[0].to && m < h.ranges[1].from;
    return {
      open: false,
      text: (isLunch ? 'Đang nghỉ trưa · mở lại ' : 'Đang đóng · mở lúc ') + hhmm(next.from),
    };
  }

  const cache = new Map();
  /** Gộp: khảo sát > dữ liệu sẵn có > ước tính theo loại. */
  function info(p) {
    if (cache.has(p.id)) return cache.get(p.id);
    const base = KIND[p.kind] || KIND.hall;
    const known = KNOWN[p.id] || {};
    const sv = SURVEY[p.id] || null;
    const pick = (k) => (sv && sv[k] != null && sv[k] !== '' ? sv[k] : known[k] !== undefined ? known[k] : base[k]);
    const out = {
      verified: !!sv,
      verifiedAt: sv ? sv.verifiedAt : null,
      by: sv ? sv.by : null,
      hours: (sv && sv.hours) || p.hours || '',
      hoursSource: sv && sv.hours ? 'survey' : p.hours ? 'osm' : null,
      cond: pick('cond'),
      condText: (sv && sv.condText) || (sv && sv.cond ? LABEL.cond[sv.cond] : null) || known.condText || base.condText,
      outlet: pick('outlet'),
      seats: pick('seats'),
      noise: Number(pick('noise')) || 2,
      cost: pick('cost'),
      outdoor: !!pick('outdoor'),
      crowd: sv && sv.crowd ? sv.crowd : null,      // { morning, noon, afternoon }
      planB: sv && sv.planB ? sv.planB : null,
      note: sv && sv.note ? sv.note : '',
    };
    cache.set(p.id, out);
    return out;
  }

  function costText(c) {
    if (c == null) return 'Có phí';
    if (c === 0 || (Array.isArray(c) && !c[1])) return 'Miễn phí';
    if (Array.isArray(c)) return c[0] === c[1] ? c[0] + 'k' : c[0] + 'k – ' + c[1] + 'k';
    return c + 'k';
  }

  /** bộ lọc nhanh */
  const FILTERS = [
    { id: 'free',   label: 'Miễn phí',   test: (i) => i.cond === 'free' || i.cond === 'card' || i.cond === 'own' },
    { id: 'outlet', label: 'Có ổ điện',  test: (i) => i.outlet && i.outlet !== 'none' },
    { id: 'indoor', label: 'Trong nhà',  test: (i) => !i.outdoor },
    { id: 'quiet',  label: 'Yên tĩnh',   test: (i) => i.noise <= 1 },
  ];

  /* ── Plan B: điểm dự phòng gần nhất, cùng nhu cầu ── */
  function distM(a, b) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  const byId = new Map(D.places.map((p) => [p.id, p]));

  /** { place, auto: bool, m } | null. Ưu tiên Plan B nhóm đã kiểm tra; không có thì gợi ý tự động. */
  function planB(p, at) {
    const i = info(p);
    if (i.planB && byId.has(i.planB)) {
      const q = byId.get(i.planB);
      return { place: q, auto: false, m: distM(p, q) };
    }
    if (p.kind === 'here') return null;
    let best = null, bs = Infinity;
    for (const q of D.places) {
      if (q.id === p.id) continue;
      const m = distM(p, q);
      if (m > 450) continue;
      const shared = q.needs.filter((n) => p.needs.includes(n)).length;
      if (!shared) continue;
      const qi = info(q);
      if (openState(qi.hours, at).open === false) continue;
      // cùng loại thì ưu tiên; cùng điều kiện (miễn phí / mua đồ) cũng ưu tiên
      let s = m - 60 * shared - (q.kind === p.kind ? 70 : 0) - (qi.cond === i.cond ? 40 : 0);
      if (q.kind === 'vending' && p.kind !== 'vending') s += 200;
      if (s < bs) { bs = s; best = q; }
    }
    return best ? { place: best, auto: true, m: distM(p, best) } : null;
  }

  return { info, openState, parseHours, slotOf, SLOT_LABEL, LABEL, costText, FILTERS, planB, hasSurvey: Object.keys(SURVEY).length > 0 };
})();
