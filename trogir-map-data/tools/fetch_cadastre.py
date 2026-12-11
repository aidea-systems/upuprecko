"""Downloads the official cadastral parcels of the Trogir project.

For every plot number in Identifikacija_čestica_Trogir.xlsx:
  1. the parcel is looked up on oss.uredjenazemlja.hr (parcel search, then the cadastre's record of the parcel);
  2. its borders are taken from the "Digital cadastre plan" package that the State Geodetic Administration (DGU)
     publishes on the same site for k.o. Trogir (ko-330779.zip, file katastarske_cestice.gml), by parcel id.

The coordinates are written exactly as published (EPSG:3765, HTRS96/TM, centimetres). Nothing is reprojected,
rounded or simplified here. The package holds the same parcels, ids and coordinates as the DGU INSPIRE service
used for Prečko (compared on 11 Dec 2026: 663 Prečko parcels, all identical).

The parcels within MARGIN_M of the workbook's plots are kept too, so the neighbourhood can be checked.
Those that share a border with a plot of the workbook are marked (borders_workbook_plots) and get their
cadastre record from OSS as well: the map shows them, uncoloured, around the workbook's plots.

    python tools/fetch_cadastre.py            (run from trogir-map-data/)

Needs: shapely, openpyxl.
"""
import datetime
import hashlib
import io
import json
import pathlib
import re
import sys
import zipfile

from shapely.geometry import shape

import oss
from workbook import read_workbook

DATA = pathlib.Path(__file__).resolve().parent.parent
OUT = DATA / 'official' / 'cadastre_parcels_EPSG3765.geojson'
MARGIN_M = 100
# two parcels are neighbours when their borders run together for at least this long (a shared corner is not enough)
MIN_SHARED_BORDER_M = 0.05
MEMBER = 'katastarske_cestice.gml'

FEATURE = re.compile(rb'<oss:CESTICE fid="CESTICE\.(\d+)">(.*?)</oss:CESTICE>', re.S)
POLYGON = re.compile(rb'<gml:Polygon[^>]*>(.*?)</gml:Polygon>', re.S)
OUTER = re.compile(rb'<gml:outerBoundaryIs>.*?<gml:coordinates[^>]*>(.*?)</gml:coordinates>', re.S)
INNER = re.compile(rb'<gml:innerBoundaryIs>.*?<gml:coordinates[^>]*>(.*?)</gml:coordinates>', re.S)


def tag(body, name):
    m = re.search(rb'<oss:' + name + rb'>(.*?)</oss:' + name + rb'>', body, re.S)
    return m.group(1).decode('utf-8') if m else None


def ring(txt):
    """ "x,y x,y ..." -> [[x, y], ...] with the numbers exactly as written (two decimals)."""
    return [[float(v) for v in pair.split(b',')] for pair in txt.split()]


def package_parcels(zip_bytes):
    z = zipfile.ZipFile(io.BytesIO(zip_bytes))
    info = z.getinfo(MEMBER)
    data = z.read(MEMBER)
    if b'epsg.xml#3765' not in data:
        sys.exit('The package is not in EPSG:3765 any more - the script has to be adapted before anything is written.')
    out = []
    for m in FEATURE.finditer(data):
        body = m.group(2)
        polys = [[ring(OUTER.search(p.group(1)).group(1))] + [ring(i) for i in INNER.findall(p.group(1))] for p in POLYGON.finditer(body)]
        if not polys or int(tag(body, b'CESTICA_ID')) != int(m.group(1)):
            sys.exit(f'Unexpected parcel record in the package (fid {m.group(1).decode()}).')
        out.append({
            'id': int(m.group(1)),
            'number': tag(body, b'BROJ_CESTICE'),
            'municipality_code': tag(body, b'MATICNI_BROJ_KO'),
            'graphic_area_m2': float(tag(body, b'POVRSINA_GRAFICKA')),
            'geometry': {'type': 'Polygon', 'coordinates': polys[0]} if len(polys) == 1 else {'type': 'MultiPolygon', 'coordinates': polys},
        })
    return out, datetime.datetime(*info.date_time).isoformat(timespec='seconds')


def corners(geom):
    polys = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']
    return [c for poly in polys for r in poly for c in r]


def cadastre_record(info):
    """What the map data keeps of the cadastre's record of a parcel (no names of persons)."""
    sheets = sorted({s.get('possessionSheetNumber') for s in info.get('possessionSheets', []) if s.get('possessionSheetNumber')})
    return {
        'registered_area_m2': float(info['area']),
        'locality': re.sub(r'\s+', ' ', info.get('address') or '').strip(),
        'land_use': [{'name': re.sub(r'\s+', ' ', part.get('name') or '').strip(), 'area_m2': float(part['area'])} for part in info.get('parcelParts', [])],
        'possession_sheets': sheets,
        'harmonized': info.get('isHarmonized') is True,
        # the cadastre's own links to land-registry plots (none for most parcels here: not harmonised)
        'land_registry_links': [
            {
                'zk_plot': link.get('parcelNumber'),
                'zk_plot_area_m2': float(link['area']) if link.get('area') else None,
                'zk_unit': (link.get('lrUnit') or {}).get('lrUnitNumber'),
                'main_book_id': (link.get('lrUnit') or {}).get('mainBookId'),
                'main_book': (link.get('lrUnit') or {}).get('mainBookName'),
            }
            for link in info.get('parcelLinks', [])
        ],
    }


def main():
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    plots = read_workbook()
    print(f'{len(plots)} plots in the workbook; asking oss.uredjenazemlja.hr about each ...', flush=True)

    checked_at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    found = {}
    for p in plots:
        pid = oss.find_parcel_id(p['plot'])
        info = oss.parcel_info(pid)
        if info.get('parcelId') != pid or info.get('parcelNumber') != p['plot'] or info.get('cadMunicipalityRegNum') != oss.MUNICIPALITY_CODE:
            sys.exit(f'Plot {p["plot"]}: the cadastre record of parcel {pid} is for {info.get("parcelNumber")!r} in {info.get("cadMunicipalityRegNum")!r}.')
        found[pid] = {'group': p['group'], **cadastre_record(info)}
        print(f'  {p["plot"]:8} parcel id {pid}, {info["area"]} m2', flush=True)

    print('downloading the Digital cadastre plan package of k.o. Trogir ...', flush=True)
    zip_bytes = oss.download_package()
    parcels, package_date = package_parcels(zip_bytes)
    by_id = {p['id']: p for p in parcels}
    if len(by_id) != len(parcels):
        sys.exit('The package lists a parcel id twice - nothing was written.')
    missing = [pid for pid in found if pid not in by_id]
    if missing:
        sys.exit(f'Parcels not in the package: {missing} - nothing was written.')
    for pid, extra in found.items():
        if by_id[pid]['municipality_code'] != oss.MUNICIPALITY_CODE:
            sys.exit(f'Parcel {pid} is in another cadastral municipality in the package - nothing was written.')

    xs = [c[0] for pid in found for c in corners(by_id[pid]['geometry'])]
    ys = [c[1] for pid in found for c in corners(by_id[pid]['geometry'])]
    x0, y0, x1, y1 = min(xs) - MARGIN_M, min(ys) - MARGIN_M, max(xs) + MARGIN_M, max(ys) + MARGIN_M

    wanted = {p['plot']: p for p in plots}
    kept = [p for p in parcels if p['id'] in found or any(x0 <= c[0] <= x1 and y0 <= c[1] <= y1 for c in corners(p['geometry']))]

    # the parcels around the workbook's plots: every parcel whose border runs along the border of one of them
    shapes = {p['id']: shape(p['geometry']) for p in kept}
    bordering = {}
    for p in kept:
        if p['id'] in found:
            continue
        g = shapes[p['id']]
        shared = {}
        for pid in found:
            if g.distance(shapes[pid]) == 0:
                length = g.boundary.intersection(shapes[pid].boundary).length
                if length >= MIN_SHARED_BORDER_M:
                    shared[by_id[pid]['number']] = round(length, 2)
        if shared:
            bordering[p['id']] = shared
    print(f'{len(bordering)} parcels share a border with a plot of the workbook; asking OSS for the cadastre record of each ...', flush=True)
    around = {}
    for pid in sorted(bordering, key=lambda i: by_id[i]['number']):
        p = by_id[pid]
        info = oss.parcel_info(pid)
        if info.get('parcelId') != pid or info.get('parcelNumber') != p['number'] or info.get('cadMunicipalityRegNum') != p['municipality_code']:
            sys.exit(f'Parcel {pid} ({p["number"]}): the cadastre record on OSS is for {info.get("parcelNumber")!r} in {info.get("cadMunicipalityRegNum")!r} - nothing was written.')
        around[pid] = {
            'borders_workbook_plots': [{'plot': n, 'shared_border_m': m} for n, m in sorted(bordering[pid].items())],
            **cadastre_record(info),
        }
        print(f'  {p["number"]:8} parcel id {pid}, {info["area"]} m2, borders {", ".join(sorted(bordering[pid]))}', flush=True)

    feats = []
    for p in kept:
        props = {
            'label': p['number'],
            'ref': f'{p["municipality_code"]}-{p["number"]}',
            'municipality_code': p['municipality_code'],
            'oss_parcel_id': p['id'],
            'graphic_area_m2': p['graphic_area_m2'],
            'in_workbook': p['id'] in found,
        }
        if p['id'] in found:
            if p['number'] not in wanted:
                sys.exit(f'Parcel {p["id"]} is {p["number"]!r} in the package but was found under another number - nothing was written.')
            props.update(found[p['id']])
        elif p['id'] in around:
            props.update(around[p['id']])
        feats.append({'type': 'Feature', 'properties': props, 'geometry': p['geometry']})
    feats.sort(key=lambda f: f['properties']['ref'])

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        'type': 'FeatureCollection',
        'name': 'Official cadastral parcels (DGU), coordinates as published',
        'crs': {'type': 'name', 'properties': {'name': 'urn:ogc:def:crs:EPSG::3765'}},
        'source': f'{oss.PACKAGE_URL} ({MEMBER}); parcel ids and cadastre records: {oss.OSS}/search-cad-parcels, {oss.OSS}/cad/parcel-info',
        'package_date': package_date,
        'package_sha256': hashlib.sha256(zip_bytes).hexdigest(),
        'downloaded_at': checked_at,
        'bbox_EPSG3765': [round(v, 2) for v in (x0, y0, x1, y1)],
        'features': feats,
    }, ensure_ascii=False), encoding='utf-8')
    print(f'{len(feats)} parcels -> {OUT} ({len(found)} from the workbook, {len(around)} that share a border with them, the rest within {MARGIN_M} m)')
    print(f'  package of {package_date}, {len(parcels)} parcels in k.o. Trogir')


if __name__ == '__main__':
    main()
