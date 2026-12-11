"""Builds the map layers of the Trogir project from the official cadastral parcels.

  plots.geojson     one shape per official parcel (uncut): the plots listed in Identifikacija_čestica_Trogir.xlsx
                    (group "subject" or "neighbour"), and around them the parcels that share a border with one
                    of them (group "around", context: true) - on the map without a colour, see AROUND below
  zones.geojson     one area, "Subject plots": the outline of the workbook's subject plots (predmetne čestice)
  boundary.geojson  the same outline (the app measures "area inside" against it)

The shape is the official parcel exactly as published: the EPSG:3765 coordinates are only converted to
longitude/latitude (WGS84 = ETRS89 here), 9 decimals, which reproduces every corner to under 0.1 mm.
Parcels are never clipped, split, merged or simplified. The outline of the subject plots is the union of
their official shapes - every corner of it is a corner of an official parcel.

    python tools/fetch_cadastre.py     (optional: refresh the official parcels first)
    python tools/build_plots.py        (run from trogir-map-data/)

Needs: pyproj, shapely, openpyxl.
"""
import datetime
import io
import json
import pathlib
import re
import sys

from pyproj import Transformer
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

from workbook import read_workbook

DATA = pathlib.Path(__file__).resolve().parent.parent
REPO = DATA.parent
OFFICIAL = DATA / 'official' / 'cadastre_parcels_EPSG3765.geojson'
OWNERSHIP = REPO / 'app' / 'data' / 'ownership.trogir.json'
MUNICIPALITIES = {'330779': 'Trogir'}
SUBJECT_ZONE = 'Subject plots'  # the name shown in the app; the same text is in app/src/project.ts
MIN_SHARED_BORDER_M = 0.05
# Which parcels that are not in the workbook are put on the map around its plots:
#   'workbook' - every parcel that shares a border with any plot of the workbook
#   'subject'  - only the parcels that share a border with a subject plot
#   'none'     - none
AROUND = 'workbook'

TO = Transformer.from_crs(4326, 3765, always_xy=True)
BACK = Transformer.from_crs(3765, 4326, always_xy=True)


def conv(c, fn):
    if isinstance(c[0], (int, float)):
        return fn(c)
    return [conv(k, fn) for k in c]


def to_wgs(coords):
    return conv(coords, lambda c: [round(v, 9) for v in BACK.transform(c[0], c[1])])


def natural(s):
    return [int(t) if t.isdigit() else t for t in re.split(r'(\d+)', s)]


def main():
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    official = json.loads(OFFICIAL.read_text(encoding='utf-8'))
    workbook = read_workbook()
    group_of = {p['plot']: p['group'] for p in workbook}
    by_label = {}
    for f in official['features']:
        by_label.setdefault(f['properties']['label'], []).append(f)

    missing = [pn for pn in group_of if pn not in by_label]
    if missing:
        sys.exit(f'Workbook plots with no official parcel in the download: {missing} - run tools/fetch_cadastre.py.')
    twice = [pn for pn in group_of if len(by_label[pn]) > 1]
    if twice:
        sys.exit(f'Plot numbers that occur twice in the download: {twice} - ids must be made unique first.')

    # the parcels around the workbook's plots (marked by tools/fetch_cadastre.py)
    subject_plots = {pn for pn in group_of if group_of[pn] == 'subject'}
    around = {}
    for f in official['features']:
        p = f['properties']
        borders = {b['plot'] for b in p.get('borders_workbook_plots', [])}
        if p.get('in_workbook') or not borders or AROUND == 'none' or (AROUND == 'subject' and not borders & subject_plots):
            continue
        around[p['label']] = sorted(borders, key=natural)
    twice = [pn for pn in around if len(by_label[pn]) > 1 or pn in group_of]
    if twice:
        sys.exit(f'Plot numbers that occur twice among the parcels around the workbook plots: {twice} - ids must be made unique first.')

    feats, shapes, max_dev = [], {}, 0.0
    for pn in sorted(list(group_of) + list(around), key=natural):
        f = by_label[pn][0]
        p = f['properties']
        listed = pn in group_of
        if listed and (not p.get('in_workbook') or p.get('group') != group_of[pn]):
            sys.exit(f'Plot {pn}: the download is older than the workbook - run tools/fetch_cadastre.py.')
        g = shape(f['geometry'])  # EPSG:3765, as published
        if not g.is_valid:
            sys.exit(f'Plot {pn}: the published shape is not a valid polygon.')
        shapes[pn] = g
        wgs = to_wgs(f['geometry']['coordinates'])
        # proof of exactness: converting the stored corners back gives the published coordinates
        back = conv(wgs, lambda c: list(TO.transform(c[0], c[1])))
        flat_a, flat_b = [], []
        conv(f['geometry']['coordinates'], lambda c: flat_a.append(c))
        conv(back, lambda c: flat_b.append(c))
        max_dev = max(max_dev, max(max(abs(a[0] - b[0]), abs(a[1] - b[1])) for a, b in zip(flat_a, flat_b)))
        subject = listed and group_of[pn] == 'subject'
        area = round(g.area, 1)
        props = {
            'id': pn,
            'plot_number': pn,
            'candidates': [pn],
            'kind': 'plot',
            'area_m2': area,
            'area_in_upu_m2': area if subject else 0,
            'zones': [{'zone': SUBJECT_ZONE, 'overlap_m2': area}] if subject else [],
            'registered_area_m2': p['registered_area_m2'],
            'cadastral_ref': p['ref'],
            'municipality': MUNICIPALITIES.get(p['municipality_code'], p['municipality_code']),
            'oss_parcel_id': p['oss_parcel_id'],
            'group': group_of[pn] if listed else 'around',
        }
        if not listed:
            # not one of the workbook's plots: shown for context, and it does not set the first view of the map
            props['context'] = True
            props['borders'] = around[pn]
        feats.append({'type': 'Feature', 'properties': props, 'geometry': {'type': f['geometry']['type'], 'coordinates': wgs}})

    built_at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    head = {
        'source': official['source'],
        'cadastre_package_date': official['package_date'],
        'cadastre_downloaded_at': official['downloaded_at'],
        'built_at': built_at,
    }
    (DATA / 'plots.geojson').write_text(json.dumps({
        'type': 'FeatureCollection',
        **head,
        'note': 'One feature per official cadastral parcel, geometry exactly as published (EPSG:3765 -> WGS84, 9 decimals).',
        'features': feats,
    }, ensure_ascii=False), encoding='utf-8')

    # ---- the outline of the subject plots ----
    subject = [pn for pn in group_of if group_of[pn] == 'subject']
    outline = unary_union([shapes[pn] for pn in subject])
    parts = list(outline.geoms) if outline.geom_type == 'MultiPolygon' else [outline]
    holes = sum(len(part.interiors) for part in parts)
    # every corner of the outline must be a published corner of a subject plot
    published = {tuple(c) for pn in subject for ring in ([shapes[pn].exterior] + list(shapes[pn].interiors)) for c in ring.coords}
    new_corners = [c for part in parts for ring in ([part.exterior] + list(part.interiors)) for c in ring.coords if tuple(c) not in published]
    outline_wgs = to_wgs(mapping(outline)['coordinates'])
    outline_geom = {'type': outline.geom_type, 'coordinates': outline_wgs}
    note = 'Outline of the subject plots (predmetne čestice) of the workbook: the union of their official cadastral shapes.'
    (DATA / 'zones.geojson').write_text(json.dumps({
        'type': 'FeatureCollection', **head, 'note': note,
        'features': [{'type': 'Feature', 'properties': {'zone': SUBJECT_ZONE, 'landuse_code': '', 'area_m2': round(outline.area, 1)}, 'geometry': outline_geom}],
    }, ensure_ascii=False), encoding='utf-8')
    (DATA / 'boundary.geojson').write_text(json.dumps({
        'type': 'FeatureCollection', **head, 'note': note, 'frame': 'official cadastre (EPSG:3765 -> WGS84)',
        'features': [{'type': 'Feature', 'properties': {'name': SUBJECT_ZONE, 'area_m2': round(outline.area, 1)}, 'geometry': outline_geom}],
    }, ensure_ascii=False), encoding='utf-8')

    # ---- report ----
    def shared(a, b):
        return a.boundary.intersection(b.boundary).length

    print(f'{len(feats)} parcels written to plots.geojson: {len(group_of)} of the workbook and {len(around)} around them (AROUND = {AROUND!r}); '
          f'cadastre package of {official["package_date"]}, checked on OSS {official["downloaded_at"]}')
    print(f'  around, by the workbook plots they border: {[(pn, around[pn]) for pn in sorted(around, key=natural)]}')
    print(f'  largest difference from the published coordinates: {max_dev * 1000:.3f} mm')
    print(f'  subject plots: {sorted(subject, key=natural)} - outline in {len(parts)} piece(s), {holes} hole(s), {outline.area:.1f} m2; '
          f'sum of the plots {sum(shapes[pn].area for pn in subject):.1f} m2; corners that are not published corners: {len(new_corners)}')
    print('  area by the borders vs area registered in the cadastre (m2):')
    for f in feats:
        p = f['properties']
        d = p['area_m2'] - p['registered_area_m2']
        print(f'    {p["id"]:8} {p["group"]:9} {p["area_m2"]:9.1f} {p["registered_area_m2"]:8.0f}  {d:+7.1f}')
    # neighbours: which parcels share a border with a subject plot, and which of them the workbook lists
    all_shapes = {f['properties']['label']: shape(f['geometry']) for f in official['features']}
    touching = {}
    for label, g in all_shapes.items():
        if label in subject:
            continue
        length = sum(shared(g, shapes[pn]) for pn in subject if g.intersects(shapes[pn]))
        if length >= MIN_SHARED_BORDER_M:
            touching[label] = length
    listed = {pn for pn in group_of if group_of[pn] == 'neighbour'}
    print(f'  parcels sharing a border with a subject plot: {len(touching)}')
    print(f'    not in the workbook: {[(pn, round(touching[pn], 1)) for pn in sorted(set(touching) - listed, key=natural)]}  (plot, metres of shared border)')
    print(f'    workbook neighbours that share no border with a subject plot: {sorted(listed - set(touching), key=natural)}')
    if OWNERSHIP.exists():
        own = json.loads(OWNERSHIP.read_text(encoding='utf-8'))['plots']
        print(f'  workbook plots without an ownership record: {sorted(set(group_of) - set(own), key=natural)}')
        print(f'  parcels around them with an ownership record: {sorted(set(around) & set(own), key=natural)}')
        print(f'  ownership records without a parcel on the map: {sorted(set(own) - set(group_of) - set(around), key=natural)}')


if __name__ == '__main__':
    main()
