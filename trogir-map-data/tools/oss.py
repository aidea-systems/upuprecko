"""The public services of oss.uredjenazemlja.hr used for the Trogir data (open, no login).

  search      /oss/public/search-cad-parcels/parcel-numbers   plot number + cadastral municipality -> parcel id
  parcel      /oss/public/cad/parcel-info                      the cadastre's record of one parcel
  lr unit     /oss/public/lr/lr-unit                           one land-registry unit (ZK uložak): plots, owners
  package     /oss/public/atom/ko-<code>.zip                   "Digital cadastre plan" of DGU, all parcels of one
                                                               cadastral municipality with their borders (EPSG:3765)

Requests are made one at a time with a pause, and identify themselves only by a generic client name.
"""
import json
import time
import urllib.parse
import urllib.request

OSS = 'https://oss.uredjenazemlja.hr/oss/public'
USER_AGENT = 'plot-ownership-map/1.0'
PAUSE_S = 0.8

MUNICIPALITY_CODE = '330779'  # k.o. Trogir
MUNICIPALITY_NAME = 'Trogir'
MAIN_BOOK_ID = 30911  # land-registry main book (glavna knjiga) TROGIR
PACKAGE_URL = f'{OSS}/atom/ko-{MUNICIPALITY_CODE}.zip'


def _open(url, accept, timeout):
    last = None
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT, 'Accept': accept})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001 - network hiccup or a 5xx answer: try again
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise SystemExit(f'oss.uredjenazemlja.hr did not answer: {url} ({last}) - nothing was changed, try again later.')


def get_json(path, **params):
    time.sleep(PAUSE_S)
    return json.loads(_open(f'{OSS}/{path}?{urllib.parse.urlencode(params)}', 'application/json', 40).decode('utf-8'))


def find_parcel_id(plot_number):
    """Parcel id of the plot with exactly this number in k.o. Trogir."""
    hits = get_json('search-cad-parcels/parcel-numbers', search=plot_number, municipalityRegNum=MUNICIPALITY_CODE)
    exact = [h for h in hits if h.get('value1') == plot_number]
    if len(exact) != 1:
        raise SystemExit(f'Plot {plot_number}: OSS returns {[h.get("value1") for h in hits]} - expected exactly one plot with this number.')
    return int(exact[0]['key1'])


def parcel_info(parcel_id):
    return get_json('cad/parcel-info', parcelId=parcel_id)


def lr_unit(unit_number, main_book_id=MAIN_BOOK_ID):
    """The land-registry unit with this number in the main book; exits when OSS does not return exactly that unit."""
    units = get_json('lr/lr-unit', lrUnitNumber=unit_number, mainBookId=main_book_id, historicalOverview='false')
    units = [u for u in (units if isinstance(units, list) else [units]) if str(u.get('lrUnitNumber')) == str(unit_number)]
    if len(units) != 1:
        raise SystemExit(f'ZK uložak {unit_number}: OSS returned {len(units)} units - expected one.')
    return units[0]


def download_package():
    """The cadastral municipality's package (zip) as bytes."""
    return _open(PACKAGE_URL, 'application/zip, application/octet-stream', 300)
