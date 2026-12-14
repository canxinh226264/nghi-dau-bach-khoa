"""Tạo js/paths.js — mạng đường đi bộ quanh Đại học Bách khoa Hà Nội từ OpenStreetMap.

Chạy lại khi muốn cập nhật dữ liệu (cần Internet):
    python tools/build_paths.py

Nguồn: Overpass API, dữ liệu © OpenStreetMap contributors (ODbL).
Kết quả là một đồ thị: nodes = [lat, lng], edges = [a, b, chỉ số tên đường, loại].
Trình duyệt dùng đồ thị này để tìm đường ngắn nhất (Dijkstra) trong khu vực trường,
nên chỉ đường vẫn chạy khi mạng yếu.
"""
import json
import math
import os
import sys
import urllib.parse
import urllib.request

# Khung bao: khuôn viên Bách Khoa + các phố xung quanh (Đại Cồ Việt, Trần Đại Nghĩa, Lê Thanh Nghị, Tạ Quang Bửu, Giải Phóng)
BBOX = (20.9995, 105.8385, 21.0095, 105.8505)  # nam, tây, bắc, đông
WALKABLE = (
    'footway|path|pedestrian|steps|service|residential|living_street|unclassified|'
    'tertiary|tertiary_link|secondary|secondary_link|primary|primary_link|track|corridor'
)
QUERY = f"""
[out:json][timeout:60];
way["highway"~"^({WALKABLE})$"]["access"!~"^(private|no)$"]["foot"!="no"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
(._;>;);
out body;
"""
ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
]
if hasattr(sys.stdout, 'reconfigure'):  # in tiếng Việt trên console Windows
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'js', 'paths.js')

KIND = {  # loại đoạn đường → mã ngắn (dùng để đặt tên khi đường không có tên)
    'footway': 'f', 'path': 'f', 'pedestrian': 'f', 'steps': 's', 'corridor': 'f', 'track': 'f',
    'service': 'v', 'living_street': 'v', 'residential': 'r', 'unclassified': 'r',
}


def fetch():
    data = urllib.parse.urlencode({'data': QUERY}).encode()
    last = None
    for url in ENDPOINTS:
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'nghi-dau-bk-path-builder/1.0'})
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except Exception as e:  # thử máy chủ khác
            last = e
            print('  lỗi', url, e, file=sys.stderr)
    raise SystemExit('Không tải được dữ liệu Overpass: %s' % last)


def dist(a, b):
    R, rad = 6371000, math.pi / 180
    dlat, dlng = (b[0] - a[0]) * rad, (b[1] - a[1]) * rad
    x = math.sin(dlat / 2) ** 2 + math.cos(a[0] * rad) * math.cos(b[0] * rad) * math.sin(dlng / 2) ** 2
    return 2 * R * math.asin(math.sqrt(x))


def main():
    print('Đang tải dữ liệu đường đi từ OpenStreetMap…')
    osm = fetch()
    coords = {e['id']: (e['lat'], e['lon']) for e in osm['elements'] if e['type'] == 'node'}
    ways = [e for e in osm['elements'] if e['type'] == 'way']

    # Node dùng ≥ 2 lần (ngã rẽ) hoặc ở đầu/cuối đoạn được giữ làm đỉnh; các điểm giữa chỉ để vẽ hình.
    use = {}
    for w in ways:
        for i, n in enumerate(w['nodes']):
            use[n] = use.get(n, 0) + (2 if i in (0, len(w['nodes']) - 1) else 1)

    names, name_idx = [''], {'': 0}
    node_idx, nodes = {}, []

    def nid(n):
        if n not in node_idx:
            node_idx[n] = len(nodes)
            lat, lng = coords[n]
            nodes.append([round(lat, 6), round(lng, 6)])
        return node_idx[n]

    edges = []
    for w in ways:
        tags = w.get('tags', {})
        hw = tags.get('highway', '')
        name = tags.get('name', '')
        if name not in name_idx:
            name_idx[name] = len(names)
            names.append(name)
        kind = KIND.get(hw, 'r' if not name else 'r')
        if hw in ('primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'):
            kind = 'm'  # đường lớn (đi trên vỉa hè)
        covered = 1 if tags.get('covered') in ('yes', 'arcade', 'colonnade') or tags.get('tunnel') == 'building_passage' else 0
        pts = [n for n in w['nodes'] if n in coords]
        seg = [pts[0]] if pts else []
        for n in pts[1:]:
            seg.append(n)
            if use.get(n, 0) >= 2 or n == pts[-1]:
                a, b = seg[0], seg[-1]
                if a != b:
                    length = sum(dist(coords[seg[i]], coords[seg[i + 1]]) for i in range(len(seg) - 1))
                    mid = [nid(x) for x in seg[1:-1]]
                    edges.append([nid(a), nid(b), name_idx[name], kind, round(length, 1), mid, covered])
                seg = [n]

    # bỏ các thành phần rời rạc rất nhỏ (đoạn lẻ không nối vào mạng chính)
    adj = {}
    for e in edges:
        adj.setdefault(e[0], []).append(e[1])
        adj.setdefault(e[1], []).append(e[0])
    seen, best = set(), set()
    for s in adj:
        if s in seen:
            continue
        comp, stack = {s}, [s]
        seen.add(s)
        while stack:
            u = stack.pop()
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    comp.add(v)
                    stack.append(v)
        if len(comp) > len(best):
            best = comp
    edges = [e for e in edges if e[0] in best]

    # đánh lại chỉ số node chỉ gồm node còn dùng
    keep = sorted({i for e in edges for i in [e[0], e[1]] + e[5]})
    remap = {old: new for new, old in enumerate(keep)}
    nodes = [nodes[i] for i in keep]
    edges = [[remap[e[0]], remap[e[1]], e[2], e[3], e[4], [remap[m] for m in e[5]], e[6]] for e in edges]

    out = {
        'source': '© OpenStreetMap contributors (ODbL), Overpass API',
        'bbox': BBOX,
        'names': names,
        'nodes': nodes,
        'edges': edges,
    }
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* Mạng đường đi bộ quanh ĐH Bách khoa Hà Nội — tạo bằng tools/build_paths.py, đừng sửa tay.\n')
        f.write(' * Dữ liệu © OpenStreetMap contributors (ODbL).\n')
        f.write(' * edges: [đỉnh a, đỉnh b, chỉ số tên, loại (f=lối đi bộ, s=bậc thang, v=đường nội bộ, r=ngõ/phố, m=đường lớn), dài (m), [điểm giữa]] */\n')
        f.write('window.HUST_PATHS = ')
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')
    print('Đã ghi %s: %d đỉnh, %d cạnh, %d tên đường, %.0f KB' % (
        OUT, len(nodes), len(edges), len(names), os.path.getsize(OUT) / 1024))


if __name__ == '__main__':
    main()
