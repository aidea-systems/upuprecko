"""Reads Identifikacija_čestica_Trogir.xlsx (one sheet: cadastre state, land-registry state, identification).

Layout of the sheet (row 3 holds the headers):
  A  group: "predmetne č" (subject plots) / "susjedne č" (neighbouring plots) - written on the group's first row
  B  cadastral plot number          C  possession sheet (posjedovni list)
  D  possessor                      E  address                F  share
  G  land-registry (ZK) plot        H  ZK uložak              I  owner     J  address     K  share
  L  identification cadastre <-> ZK                           M  remark
Merged cells carry one value for several rows (a plot with several possessors or several ZK owners).
"""
import pathlib
import re

import openpyxl

REPO = pathlib.Path(__file__).resolve().parent.parent.parent
WORKBOOK = REPO / 'Identifikacija_čestica_Trogir.xlsx'
FIRST_ROW = 4
GROUPS = {'predmetne č': 'subject', 'susjedne č': 'neighbour'}


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return re.sub(r'\s+', ' ', str(v)).strip()


def clean_name(v):
    """Owner / possessor name without the OIB the workbook writes after it ("NAME, OIB: 123" or "NAME (123)")."""
    s = text(v)
    s = re.sub(r'[\s,]*OIB\s*:?\s*\d{11}\s*$', '', s, flags=re.I)
    s = re.sub(r'\s*\(\d{11}\)\s*$', '', s)
    return s.strip()


def read_workbook(path=WORKBOOK):
    """Returns the plots in workbook order:
    [{plot, group, possession_sheet, possessors: [{name, share}], zk: [{plot, unit, owners: [{name, share}],
      identification, remark}]}]
    """
    ws = openpyxl.load_workbook(path).worksheets[0]
    # value of the top-left cell for every cell of a merged range
    filled = {}
    for rng in ws.merged_cells.ranges:
        top = ws.cell(rng.min_row, rng.min_col).value
        for r in range(rng.min_row, rng.max_row + 1):
            for c in range(rng.min_col, rng.max_col + 1):
                filled[(r, c)] = top
    raw = lambda r, c: ws.cell(r, c).value
    val = lambda r, c: filled.get((r, c), ws.cell(r, c).value)

    plots, group, cur = [], None, None
    for r in range(FIRST_ROW, ws.max_row + 1):
        if text(raw(r, 1)):
            key = text(raw(r, 1)).rstrip('.').lower()
            if key not in GROUPS:
                raise SystemExit(f'Row {r}: unknown group {raw(r, 1)!r} in column A')
            group = GROUPS[key]
        number = text(val(r, 2))
        if not number:
            if any(text(raw(r, c)) for c in range(3, 14)):
                raise SystemExit(f'Row {r}: data without a plot number')
            continue
        if cur is None or cur['plot'] != number:
            if any(p['plot'] == number for p in plots):
                raise SystemExit(f'Row {r}: plot {number} appears twice in the workbook')
            if group is None:
                raise SystemExit(f'Row {r}: plot {number} has no group in column A')
            cur = {'plot': number, 'group': group, 'possession_sheet': text(val(r, 3)), 'possessors': [], 'zk': [], 'row': r}
            plots.append(cur)
        # possessor: only where the cell itself holds a name (a merged cell is one possessor, not one per row)
        if text(raw(r, 4)):
            cur['possessors'].append({'name': clean_name(raw(r, 4)), 'share': text(raw(r, 6))})
        # land registry: a row with a ZK plot or an owner of its own
        if text(raw(r, 7)) or text(raw(r, 9)):
            zk_plot = text(val(r, 7))
            entry = next((z for z in cur['zk'] if z['plot'] == zk_plot), None)
            if entry is None:
                entry = {'plot': zk_plot, 'unit': text(val(r, 8)), 'owners': [], 'identification': '', 'remark': ''}
                cur['zk'].append(entry)
            if text(val(r, 9)):
                entry['owners'].append({'name': clean_name(val(r, 9)), 'share': text(val(r, 11))})
            if text(raw(r, 12)) and not entry['identification']:
                entry['identification'] = text(raw(r, 12))
            if text(raw(r, 13)) and not entry['remark']:
                entry['remark'] = text(raw(r, 13))
    return plots


if __name__ == '__main__':
    import io
    import json
    import sys

    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    for p in read_workbook():
        print(json.dumps(p, ensure_ascii=False))
