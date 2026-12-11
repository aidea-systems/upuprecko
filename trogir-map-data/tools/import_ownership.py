"""Imports the ownership data of the Trogir project from Identifikacija_čestica_Trogir.xlsx into
app/data/ownership.trogir.json, checking every row against oss.uredjenazemlja.hr on the way.

What is stored as the owners of a plot
  - the workbook gives a land-registry (ZK) state for the plot: the land-registry owners, with the shares the
    land registry shows today (the workbook's shares are reported where they differ). When the plot corresponds
    to ZK plots of different owners, all of them are listed and the shares are left empty - how the plot divides
    between them is not known;
  - the workbook gives only the cadastre state: the cadastre's possessors, and the notes say so.
Names are written as in the workbook, without the OIB. No OIB or address is stored.

Status: Owned when the owners are 100 % ours (OUR_OWNERS), otherwise Not owned - the rule used for Prečko.

    python tools/import_ownership.py              writes the file if it does not exist yet
    python tools/import_ownership.py --overwrite  replaces it (the old file is kept in _backup_before_reimport/)

Run from trogir-map-data/. Needs: openpyxl.
"""
import datetime
import io
import json
import pathlib
import re
import shutil
import sys
from fractions import Fraction

import oss
from workbook import WORKBOOK, read_workbook

DATA = pathlib.Path(__file__).resolve().parent.parent
REPO = DATA.parent
OUT = REPO / 'app' / 'data' / 'ownership.trogir.json'
PLOTS = DATA / 'plots.geojson'
REPORT = DATA / 'ownership_import_report.txt'

# Owners that count as "us" in Trogir - the name starts with one of these (case and spaces ignored).
# Keep the same list as ourOwners of the Trogir project in app/src/project.ts.
OUR_OWNERS = []

GROUP_TEXT = {'subject': 'subject plot (predmetna čestica)', 'neighbour': 'neighbouring plot (susjedna čestica)'}


# ---------- names and shares ----------

def tokens(name):
    s = re.sub(r'[^\w\s]', '', name.upper(), flags=re.U)
    return tuple(sorted(s.split()))


def same_name(a, b):
    """Same owner written differently: case, punctuation and word order do not matter ("VINKO BILIĆ" = "BILIĆ VINKO");
    the cadastre adds the place to some names ("..., TROGIR")."""
    ta, tb = tokens(a), tokens(b)
    if ta == tb:
        return True
    short, long = (ta, tb) if len(ta) < len(tb) else (tb, ta)
    extra = list(long)
    for t in short:
        if t not in extra:
            return False
        extra.remove(t)
    return all(t == 'TROGIR' for t in extra)


def frac(text):
    m = re.fullmatch(r'\s*(\d+)\s*/\s*(\d+)\s*', text or '')
    if m and int(m.group(2)):
        return Fraction(int(m.group(1)), int(m.group(2)))
    m = re.fullmatch(r'\s*(\d+)\s*', text or '')
    return Fraction(int(m.group(1))) if m else None


def fmt(f):
    return str(f.numerator) if f.denominator == 1 else f'{f.numerator}/{f.denominator}'


def merged(rows):
    """[(name, Fraction|None)] with the rows of the same owner added up."""
    out = []
    for name, share in rows:
        hit = next((o for o in out if same_name(o[0], name)), None)
        if hit is None:
            out.append([name, share])
        else:
            hit[1] = hit[1] + share if hit[1] is not None and share is not None else None
    return [(n, s) for n, s in out]


def same_owners(a, b):
    return len(a) == len(b) and all(any(same_name(n, m) and s == t for m, t in b) for n, s in a)


def is_ours(name):
    key = re.sub(r'\s+', ' ', name.upper()).strip()
    return any(key.startswith(re.sub(r'\s+', ' ', o.upper()).strip()) for o in OUR_OWNERS)


def show(rows):
    return '; '.join(f'{n} {fmt(s) if s is not None else "(share not readable)"}' for n, s in rows)


# ---------- the land registry on OSS ----------

def strip_tags(s):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]*>', ' ', s or '')).strip()


def registry_state(unit):
    """Owners (added up per owner), plots, pending registrations, pre-registrations and encumbrances of one ZK uložak."""
    rows, pre = [], []
    for share in (unit.get('ownershipSheetB') or {}).get('lrUnitShares', []):
        m = re.search(r':\s*(\d+)\s*/\s*(\d+)\s*$', strip_tags(share.get('description')))
        value = Fraction(int(m.group(1)), int(m.group(2))) if m and int(m.group(2)) else None
        names = [strip_tags(o.get('name')) for o in share.get('lrOwners', []) if strip_tags(o.get('name'))]
        if not names and strip_tags(share.get('publicOrCommonGood')):
            names = [strip_tags(share.get('publicOrCommonGood'))]
        for n in names:
            rows.append((n, value if len(names) == 1 else None))
        for sub in share.get('subSharesAndEntries', []):
            d = strip_tags(sub.get('description'))
            if re.search(r'predbilje[zž]b', d, re.I):
                z = re.search(r'Z-\d+/\d{4}', d)
                who = ', '.join(strip_tags(o.get('name')) for o in sub.get('lrOwners', []) if strip_tags(o.get('name')))
                pre.append(f'{who or "(nobody named)"}{f" ({z.group(0)})" if z else ""}')
    burdens = []
    for group in (unit.get('encumbranceSheetC') or {}).get('lrEntryGroups', []):
        on = strip_tags(group.get('description'))
        for e in group.get('lrEntries', []):
            d = strip_tags(e.get('description'))
            kind = 'založno pravo' if re.search(r'zalo[zž]no pravo', d, re.I) else 'entry'
            amount = re.search(r'u iznosu od ([\d.,]+ ?[A-Z]{2,3})', d)
            z = re.search(r'Z-\d+/\d{4}', d)
            # the beneficiaries are not written down: they are private persons
            burdens.append(f'{kind}{f" {amount.group(1)}" if amount else ""}{f" ({z.group(0)})" if z else ""} – {on}')
    return {
        'owners': merged(rows),
        'plots': [strip_tags(p.get('parcelNumber')) for p in (unit.get('possessionSheetA1') or {}).get('lrParcels', [])],
        'plumbs': [strip_tags(p.get('fileNumber')) if isinstance(p, dict) else strip_tags(p) for p in unit.get('activePlumbs', [])],
        'last_entry': strip_tags(unit.get('lastDiaryNumber')) or None,
        'pre_registrations': pre,
        'encumbrances': burdens,
    }


# ---------- one plot ----------

def build_record(p, info, units, plot_props, today, now, report):
    """The ownership record of one workbook plot; differences between the workbook and OSS go to `report`."""
    diffs = []
    notes = [f'Source: {WORKBOOK.name} – {GROUP_TEXT[p["group"]]}; checked on OSS (oss.uredjenazemlja.hr) on {today}.']
    sheets = ', '.join(sorted({s.get('possessionSheetNumber') for s in info.get('possessionSheets', []) if s.get('possessionSheetNumber')}))
    locality = strip_tags(info.get('address'))
    notes.append(f'k.o. Trogir · posjedovni list {sheets or "?"} · area {info["area"]} m² (cadastre){f" · {locality}" if locality else ""}')
    use = ', '.join(f'{strip_tags(part.get("name"))} {part["area"]} m²' for part in info.get('parcelParts', []))
    if use:
        notes.append(f'Land use (cadastre): {use}')

    # --- cadastre state: workbook against OSS ---
    wb_poss = merged([(o['name'], frac(o['share'])) for o in p['possessors']])
    oss_poss = merged([(strip_tags(o.get('name')), frac(o.get('ownership'))) for s in info.get('possessionSheets', []) for o in s.get('possessors', [])])
    notes.append(f'Cadastre (possessors): {show(wb_poss)}')
    if not same_owners(wb_poss, oss_poss):
        diffs.append(f'cadastre possessors: workbook "{show(wb_poss)}", OSS "{show(oss_poss)}"')
    if p['possession_sheet'] and p['possession_sheet'] not in sheets.split(', '):
        diffs.append(f'possession sheet: workbook {p["possession_sheet"]}, OSS {sheets or "none"}')

    # --- land-registry state ---
    oss_links = {(link.get('parcelNumber'), (link.get('lrUnit') or {}).get('lrUnitNumber')) for link in info.get('parcelLinks', [])}
    owner_sets, seen_units = [], set()
    for z in p['zk']:
        partial = z['plot'].upper().startswith('D') or 'DIJELOM' in z['identification'].upper()
        number = re.sub(r'^[Dd]\s*', '', z['plot'])
        state = registry_state(units[z['unit']])
        wb_owners = merged([(o['name'], frac(o['share'])) for o in z['owners']])
        reg_owners = state['owners']
        if number not in state['plots']:
            diffs.append(f'ZK plot {number}: not listed in ZK uložak {z["unit"]} on OSS (it lists {", ".join(state["plots"])})')
        # the workbook's spelling of each owner where it is the same owner; the land registry's shares
        owners = [(next((n for n, _ in wb_owners if same_name(n, rn)), rn), rs) for rn, rs in reg_owners]
        if not same_owners(wb_owners, reg_owners):
            same_people = len(wb_owners) == len(reg_owners) and all(any(same_name(n, m) for m, _ in reg_owners) for n, _ in wb_owners)
            what = 'shares' if same_people else 'owners'
            diffs.append(f'ZK uložak {z["unit"]} (ZK plot {number}): {what} differ – workbook "{show(wb_owners)}", land registry "{show(reg_owners)}"; the land registry is used')
        owner_sets.append(owners)
        ident = f' – workbook: "{z["identification"]}"' if z['identification'] else ''
        notes.append(f'Land registry: {"part of " if partial else ""}ZK plot {number} · ZK uložak {z["unit"]} · {show(owners)}{ident}')
        z['_linked_on_oss'] = (number, z['unit']) in oss_links
        if z['unit'] in seen_units:  # what follows is about the ZK uložak, not the ZK plot: say it once
            continue
        seen_units.add(z['unit'])
        if state['plumbs']:
            notes.append(f'Pending registrations (plombe) in ZK uložak {z["unit"]}: {", ".join(state["plumbs"])}')
            diffs.append(f'ZK uložak {z["unit"]}: pending registration (plomba) {", ".join(state["plumbs"])} – the owners may be about to change')
        if state['pre_registrations']:
            notes.append(f'Pre-registration of ownership (predbilježba) in ZK uložak {z["unit"]}: {"; ".join(state["pre_registrations"])}')
            diffs.append(f'ZK uložak {z["unit"]}: pre-registration of ownership (predbilježba) for {"; ".join(state["pre_registrations"])} – not in the workbook')
        if state['encumbrances']:
            notes.append(f'Encumbrances (List C) in ZK uložak {z["unit"]}: {"; ".join(state["encumbrances"])}')
    wb_links = {(re.sub(r'^[Dd]\s*', '', z['plot']), z['unit']) for z in p['zk']}
    if oss_links - wb_links:
        diffs.append(f'the cadastre on OSS also links this parcel to: {", ".join(f"ZK plot {a} (ZK uložak {b})" for a, b in sorted(oss_links - wb_links))}')

    if p['zk']:
        from_cadastre = [z for z in p['zk'] if z['_linked_on_oss']]
        if len(from_cadastre) == len(p['zk']):
            notes.append('The cadastre and the land registry are not harmonised for this parcel; the cadastre on OSS links it to the ZK plot(s) above.')
        else:
            remark = next((z['remark'] for z in p['zk'] if z['remark']), '')
            notes.append('The cadastre and the land registry are not harmonised for this parcel and the cadastre on OSS links it to no ZK plot; '
                         f'the identification above is the workbook\'s{f" ({remark})" if remark else ""}.')
        if all(same_owners(owner_sets[0], s) for s in owner_sets[1:]):
            owners = [{'name': n, 'share': fmt(s) if s is not None else ''} for n, s in owner_sets[0]]
            notes.append('Owners shown: the land-registry owners.')
        else:
            owners = []
            for s in owner_sets:
                for n, _ in s:
                    if not any(same_name(n, o['name']) for o in owners):
                        owners.append({'name': n, 'share': ''})
            notes.append('Owners shown: the owners of all the ZK plots above. How the plot divides between them is not known, so the shares are left empty.')
            diffs.append('corresponds to ZK plots of different owners – shares left empty')
    else:
        owners = [{'name': n, 'share': fmt(s) if s is not None else ''} for n, s in wb_poss]
        notes.append('Owners shown: the cadastre\'s possessors. The workbook gives no land-registry (ZK) state for this plot, and the cadastre on OSS links it to no ZK plot.'
                     if not oss_links else 'Owners shown: the cadastre\'s possessors. The workbook gives no land-registry (ZK) state for this plot.')

    area_diff = plot_props['area_m2'] - plot_props['registered_area_m2']
    if abs(area_diff) >= 1:
        notes.append(f'Area by the official borders: {plot_props["area_m2"]:.0f} m² ({area_diff:+.0f} m² against the area registered in the cadastre).')

    ours = [o for o in owners if is_ours(o['name'])]
    if not ours:
        our_share = '0'
    elif all(frac(o['share']) is not None for o in ours):
        our_share = fmt(sum((frac(o['share']) for o in ours), Fraction(0)))
    else:
        our_share = ''
    status = 'owned' if our_share == '1' else 'not_owned'
    report.append((p['plot'], p['group'], status, owners, diffs))
    return {'status': status, 'owners': owners, 'ourShare': our_share, 'contact': '', 'notes': '\n'.join(notes), 'updatedAt': now}


def main():
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    overwrite = '--overwrite' in sys.argv[1:]
    if OUT.exists() and not overwrite:
        sys.exit(f'{OUT} exists already - it may hold edits made in the app. Run with --overwrite to replace it (a backup is kept).')
    plots = read_workbook()
    on_map = {f['properties']['plot_number']: f['properties'] for f in json.loads(PLOTS.read_text(encoding='utf-8'))['features']}
    missing = [p['plot'] for p in plots if p['plot'] not in on_map]
    if missing:
        sys.exit(f'Workbook plots that are not on the map: {missing} - run tools/fetch_cadastre.py and tools/build_plots.py first.')

    print('reading the land-registry units named in the workbook from OSS ...', flush=True)
    units = {}
    for p in plots:
        for z in p['zk']:
            if z['unit'] not in units:
                units[z['unit']] = oss.lr_unit(z['unit'])
                print(f'  ZK uložak {z["unit"]}', flush=True)

    stamp = datetime.datetime.now(datetime.timezone.utc)
    now = stamp.isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    today = f'{stamp.day} {stamp.strftime("%b %Y")}'
    report, records = [], {}
    print('reading the cadastre record of every plot from OSS ...', flush=True)
    for p in plots:
        info = oss.parcel_info(on_map[p['plot']]['oss_parcel_id'])
        if info.get('parcelNumber') != p['plot']:
            sys.exit(f'Plot {p["plot"]}: OSS returns {info.get("parcelNumber")!r} for its parcel id - run tools/fetch_cadastre.py.')
        records[p['plot']] = build_record(p, info, units, on_map[p['plot']], today, now, report)

    if OUT.exists():
        keep = DATA / '_backup_before_reimport' / f'ownership.trogir.{stamp.strftime("%Y%m%dT%H%M%SZ")}.json'
        keep.parent.mkdir(exist_ok=True)
        shutil.copyfile(OUT, keep)
        print(f'old file kept as {keep}')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({'version': 1, 'savedAt': now, 'plots': records, 'reviews': {}, 'edits': {}}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    lines = [f'Trogir ownership import, {today} – {WORKBOOK.name} checked against oss.uredjenazemlja.hr', '']
    for pn, group, status, owners, diffs in report:
        who = '; '.join(f'{o["name"]} {o["share"] or "(share unknown)"}' for o in owners)
        lines.append(f'{pn:8} {group:9} {status:9} {who}')
        lines += [f'           ! {d}' for d in diffs]
    with_diff = [r for r in report if r[4]]
    lines += ['', f'{len(report)} plots imported; {len(with_diff)} with something to look at (marked "!").']
    REPORT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('\n'.join(lines))
    print(f'\n-> {OUT}\n-> {REPORT}')


if __name__ == '__main__':
    main()
