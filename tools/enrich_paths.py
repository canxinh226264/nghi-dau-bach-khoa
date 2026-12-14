"""Bổ sung lối đi nội bộ còn thiếu, gắn thuộc tính covered=true cho đoạn có mái che,
và xuất đồng thời js/paths.js + js/paths.geojson (Task A3).

Chạy:
    python tools/enrich_paths.py
"""
import json
import math
import os
import re
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS_PATH = os.path.join(ROOT, 'js', 'paths.js')
GEOJSON_PATH = os.path.join(ROOT, 'js', 'paths.geojson')


def dist_m(a, b):
    R, rad = 6371000.0, math.pi / 180.0
    dlat, dlng = (b[0] - a[0]) * rad, (b[1] - a[1]) * rad
    x = math.sin(dlat / 2) ** 2 + math.cos(a[0] * rad) * math.cos(b[0] * rad) * math.sin(dlng / 2) ** 2
    return 2.0 * R * math.asin(math.sqrt(x))


# Các lối đi bộ nội bộ bổ sung từ khảo sát thực tế (OSRM/OSM thiếu lối nối cửa tòa / cổng trường).
# Mỗi mục: (tên lối đi, loại, covered, danh sách tọa độ [lat, lng] nối liên tiếp)
CUSTOM_LINKS = [
    # Hành lang có mái che khu D3 – D3-5 – D5 – D7 – D9
    ('Hành lang có mái che D3 – D3-5 – D5', 'f', True, [
        [21.004773, 105.845011],  # Tòa D3
        [21.004628, 105.845208],  # nút OSM gần D3
        [21.004521, 105.845207],  # Khối nối D3-5
        [21.004359, 105.844948],  # Tòa D5
        [21.004269, 105.844890],  # nút OSM D5-D7
        [21.004089, 105.844910],  # Tòa D7
    ]),
    ('Hành lang có mái che D7 – D9', 'f', True, [
        [21.004089, 105.844910],  # Tòa D7
        [21.003869, 105.844812],  # nút gần D7
        [21.003817, 105.844134],  # Tòa D9
    ]),
    # Lối đi bộ ven Hồ Tiền nối D6/D8 → Hồ Tiền → D9 → Cổng Trần Đại Nghĩa (rút ngắn tuyến D8 ↔ Trần Đại Nghĩa)
    ('Lối đi bộ ven Hồ Tiền – D9', 'f', False, [
        [21.004130, 105.842984],  # bờ tây Hồ Tiền gần D6/D8
        [21.004065, 105.843360],  # Hồ Tiền
        [21.004029, 105.843760],  # bờ đông Hồ Tiền
        [21.003817, 105.844134],  # Tòa D9
        [21.003612, 105.844303],  # lối ra cổng Trần Đại Nghĩa
        [21.003555, 105.844708],  # Phố Trần Đại Nghĩa (gần Sivimart)
    ]),
    # Sảnh có mái che Thư viện Tạ Quang Bửu ↔ D9 / Quảng trường TQB
    ('Sảnh có mái che Thư viện Tạ Quang Bửu', 'f', True, [
        [21.004668, 105.844156],  # trước Thư viện TQB
        [21.004437, 105.844135],  # Thư viện Tạ Quang Bửu
        [21.004059, 105.844460],  # hướng D9 / D7
    ]),
    # Sảnh có mái che Nhà B1
    ('Sảnh có mái che Nhà B1', 'f', True, [
        [21.004496, 105.846619],  # Nhà B1
        [21.004343, 105.846437],  # nút đường trước B1
    ]),
    # Lối vào Nhà TC & nối sang Nhà thi đấu / Sân vận động
    ('Lối vào Nhà TC', 'f', True, [
        [21.002656, 105.845854],  # nút đường tây TC
        [21.002710, 105.846508],  # Nhà TC
    ]),
    ('Lối đi bộ Nhà TC – Nhà thi đấu', 'f', False, [
        [21.002710, 105.846508],  # Nhà TC
        [21.003204, 105.846825],  # Nhà thi đấu
        [21.003138, 105.846027],  # nút ngõ 40 TQB
    ]),
    ('Lối đi bộ Nhà TC – Sân vận động', 'f', False, [
        [21.002710, 105.846508],  # Nhà TC
        [21.002134, 105.846755],  # lối nam TC
        [21.002199, 105.847863],  # Sân vận động Bách Khoa
    ]),
    # Hành lang có mái che khu C (C1 – C2 – C9 và C1 – C3 – C4 – C5 – C10)
    ('Hành lang có mái che C1 – C2 – C9', 'f', True, [
        [21.006931, 105.843109],  # Tòa C1
        [21.006458, 105.842484],  # Tòa C2
        [21.005890, 105.842123],  # Tòa C9
    ]),
    ('Hành lang có mái che C1 – C3 – C4 – C5 – C10', 'f', True, [
        [21.006931, 105.843109],  # Tòa C1
        [21.006566, 105.843989],  # Tòa C3
        [21.006177, 105.844045],  # Tòa C4
        [21.005772, 105.844036],  # Tòa C5
        [21.005451, 105.844064],  # Tòa C10
    ]),
]

# Vùng hành lang có mái che sẵn trên OSM (khu C1–C10, D3–D5)
COVERED_ZONES = [
    # (min_lat, min_lng, max_lat, max_lng)
    (21.00440, 105.84490, 21.00485, 105.84538),  # Khối nối D3-5 & sảnh D3/D5
    (21.00680, 105.84290, 21.00712, 105.84330),  # Sảnh C1
]


def in_covered_zone(pt):
    lat, lng = pt
    for s, w, n, e in COVERED_ZONES:
        if s <= lat <= n and w <= lng <= e:
            return True
    return False


def main():
    with open(JS_PATH, encoding='utf-8') as f:
        txt = f.read()
    m = re.search(r'window\.HUST_PATHS\s*=\s*(\{.*\});', txt, re.S)
    if not m:
        raise SystemExit('Không đọc được HUST_PATHS từ js/paths.js')
    P = json.loads(m.group(1))

    nodes = P['nodes']
    names = P['names']
    name_idx = {n: i for i, n in enumerate(names)}

    # Nếu chạy lại nhiều lần: bỏ các cạnh tùy chỉnh cũ (tên nằm trong CUSTOM_LINKS) để tránh trùng lặp
    custom_names = {c[0] for c in CUSTOM_LINKS}
    edges = []
    for e in P['edges']:
        ename = names[e[2]] if e[2] < len(names) else ''
        if ename in custom_names:
            continue
        cov = e[6] if len(e) > 6 else 0
        if not cov and e[3] == 'f':
            pa, pb = nodes[e[0]], nodes[e[1]]
            if in_covered_zone(pa) and in_covered_zone(pb):
                cov = 1
        edges.append([e[0], e[1], e[2], e[3], e[4], e[5], cov])

    # Tìm đỉnh đồ thị hiện có gần nhất (trong bán kính 18m) để gắn khớp vào mạng lưới OSM
    verts = set()
    for e in edges:
        verts.add(e[0])
        verts.add(e[1])

    def get_or_add_node(pt):
        best_v, best_d = None, 18.0
        for v in verts:
            d = dist_m(pt, nodes[v])
            if d < best_d:
                best_d = d
                best_v = v
        if best_v is not None:
            return best_v
        idx = len(nodes)
        nodes.append([round(pt[0], 6), round(pt[1], 6)])
        verts.add(idx)
        return idx

    added = 0
    for cname, kind, covered, coords in CUSTOM_LINKS:
        if cname not in name_idx:
            name_idx[cname] = len(names)
            names.append(cname)
        ni = name_idx[cname]
        vids = [get_or_add_node(pt) for pt in coords]
        for i in range(len(vids) - 1):
            a, b = vids[i], vids[i + 1]
            if a == b:
                continue
            length = round(dist_m(nodes[a], nodes[b]), 1)
            edges.append([a, b, ni, kind, length, [], 1 if covered else 0])
            added += 1

    # Dọn lại chỉ số node dùng thực tế
    keep = sorted({i for e in edges for i in [e[0], e[1]] + e[5]})
    remap = {old: new for new, old in enumerate(keep)}
    nodes = [nodes[i] for i in keep]
    edges = [[remap[e[0]], remap[e[1]], e[2], e[3], e[4], [remap[x] for x in e[5]], e[6]] for e in edges]

    out = {
        'source': P.get('source', '© OpenStreetMap contributors (ODbL)') + ' + khảo sát nội bộ HUST',
        'bbox': P['bbox'],
        'names': names,
        'nodes': nodes,
        'edges': edges,
    }

    with open(JS_PATH, 'w', encoding='utf-8') as f:
        f.write('/* Mạng đường đi bộ quanh ĐH Bách khoa Hà Nội — tạo bằng tools/build_paths.py & tools/enrich_paths.py.\n')
        f.write(' * Dữ liệu © OpenStreetMap contributors (ODbL) + bổ sung lối đi nội bộ & mái che (covered).\n')
        f.write(' * edges: [đỉnh a, đỉnh b, chỉ số tên, loại (f/s/v/r/m), dài (m), [điểm giữa], covered (0|1)] */\n')
        f.write('window.HUST_PATHS = ')
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')

    # Xuất js/paths.geojson (chuẩn GeoJSON FeatureCollection có thuộc tính covered: true/false)
    features = []
    covered_count = 0
    for e in edges:
        a, b, ni, kind, length, mid, cov = e
        poly = [a] + mid + [b]
        coords = [[nodes[i][1], nodes[i][0]] for i in poly]  # GeoJSON là [lng, lat]
        if cov:
            covered_count += 1
        features.append({
            'type': 'Feature',
            'properties': {
                'name': names[ni] or '',
                'kind': kind,
                'length_m': length,
                'covered': bool(cov),
            },
            'geometry': {
                'type': 'LineString',
                'coordinates': coords,
            },
        })

    geojson = {
        'type': 'FeatureCollection',
        'name': 'hust-campus-walkways',
        'features': features,
    }
    with open(GEOJSON_PATH, 'w', encoding='utf-8') as f:
        json.dump(geojson, f, ensure_ascii=False, separators=(',', ':'))

    print(f'Đã cập nhật {JS_PATH}: {len(nodes)} đỉnh, {len(edges)} cạnh (+{added} đoạn nội bộ, {covered_count} đoạn có mái che).')
    print(f'Đã xuất {GEOJSON_PATH}: {len(features)} features ({os.path.getsize(GEOJSON_PATH)/1024:.0f} KB).')


if __name__ == '__main__':
    main()
