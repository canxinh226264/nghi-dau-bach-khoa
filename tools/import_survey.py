"""Chuyển file khảo sát địa điểm (CSV) thành js/survey.js.

Cách dùng:
    1. Điền docs/khao-sat-dia-diem.csv (hoặc tải sheet khảo sát trên Google Sheets về dạng CSV, giữ nguyên tên cột).
       Chỉ điền những dòng đã đi khảo sát thực tế; dòng nào để trống cột verifiedAt sẽ bị bỏ qua.
    2. python tools/import_survey.py [đường_dẫn_csv]

Cột (giá trị hợp lệ):
    placeId        id địa điểm trong js/data.js (không sửa)
    name           tên (chỉ để đọc, không dùng)
    verifiedAt     ngày khảo sát, dạng 2026-12-08  ← bắt buộc
    by             người khảo sát
    hours          giờ mở cửa thực tế, vd 07:00 – 22:00, hoặc "Mở 24/7"
    cond           free | card | buy | paid
    condText       mô tả điều kiện (không bắt buộc), vd "Gọi 1 đồ uống, ngồi bao lâu cũng được"
    outlet         none | few | some | many
    seats          none | few | some | many
    noise          1 (yên tĩnh) | 2 | 3 (ồn)
    costMin,costMax  nghìn đồng, vd 25 và 45; miễn phí thì 0 và 0
    crowdMorning,crowdNoon,crowdAfternoon   1 vắng | 2 vừa | 3 đông
    outdoor        1 nếu ngoài trời, 0 nếu trong nhà
    planB          placeId của điểm dự phòng gần đó
    note           ghi chú ngắn hiện trong hộp chi tiết
"""
import csv
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'docs', 'khao-sat-dia-diem.csv')
OUT = os.path.join(ROOT, 'js', 'survey.js')
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ENUMS = {
    'cond': {'free', 'card', 'buy', 'paid'},
    'outlet': {'none', 'few', 'some', 'many'},
    'seats': {'none', 'few', 'some', 'many'},
}


def level(v):
    v = (v or '').strip()
    return int(v) if v in ('1', '2', '3') else None


def main():
    out, problems = {}, []
    with open(SRC, encoding='utf-8-sig', newline='') as f:
        for n, row in enumerate(csv.DictReader(f), start=2):
            pid = (row.get('placeId') or '').strip()
            date = (row.get('verifiedAt') or '').strip()
            if not pid or not date:
                continue
            if not re.match(r'^\d{4}-\d{2}-\d{2}$', date):
                problems.append(f'dòng {n} ({pid}): verifiedAt phải có dạng 2026-12-08')
                continue
            rec = {'verifiedAt': date}
            for k in ('by', 'hours', 'condText', 'planB', 'note'):
                if (row.get(k) or '').strip():
                    rec[k] = row[k].strip()
            for k, allowed in ENUMS.items():
                v = (row.get(k) or '').strip().lower()
                if v:
                    if v in allowed:
                        rec[k] = v
                    else:
                        problems.append(f'dòng {n} ({pid}): {k}="{v}" không hợp lệ ({", ".join(sorted(allowed))})')
            if level(row.get('noise')):
                rec['noise'] = level(row.get('noise'))
            lo, hi = (row.get('costMin') or '').strip(), (row.get('costMax') or '').strip()
            if lo or hi:
                try:
                    rec['cost'] = [int(lo or hi), int(hi or lo)]
                except ValueError:
                    problems.append(f'dòng {n} ({pid}): costMin/costMax phải là số (nghìn đồng)')
            crowd = {s: level(row.get(c)) for s, c in
                     (('morning', 'crowdMorning'), ('noon', 'crowdNoon'), ('afternoon', 'crowdAfternoon'))}
            if any(crowd.values()):
                rec['crowd'] = crowd
            od = (row.get('outdoor') or '').strip()
            if od in ('0', '1'):
                rec['outdoor'] = od == '1'
            out[pid] = rec

    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* Dữ liệu khảo sát thực tế — TẠO TỰ ĐỘNG bằng tools/import_survey.py từ docs/khao-sat-dia-diem.csv.\n')
        f.write(' * Đừng sửa tay: sửa file CSV rồi chạy lại  python tools/import_survey.py\n */\n')
        f.write('window.HUST_SURVEY = ')
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write(';\n')
    print(f'Đã ghi {OUT}: {len(out)} địa điểm đã khảo sát.')
    for p in problems:
        print('  ⚠', p)


if __name__ == '__main__':
    main()
