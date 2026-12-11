import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type maplibregl from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import type { BoundaryFC, FeatureEdit, PlotGeometry, PlotProps, PlotRecord, PlotsFC, Polygon, ZoneProps, ZonesFC } from './types';
import { config, zoneBand } from './config';
import { project } from './project';
import { strings as t } from './i18n/strings';
import { bboxOf, cornerNeighbours, interiorPoint, shiftCollection, type BBox } from './lib/geo';
import { applyEdits, checkRename, displayStatus, getRecord, normalizeDoc } from './lib/ownership';
import { computeZoneStats, resolveFeature } from './lib/zoneStats';
import { buildImport } from './lib/importRows';
import { exportExcel, exportGeojson, exportJson, readImportFile } from './lib/fileIO';
import { fmtPct, sortPlotNumbers } from './lib/format';
import { areaOf, buildAreaContext, measure } from './lib/area';
import { LocalJsonRepository } from './storage/localJsonRepository';
import { useOwnership } from './storage/useOwnership';
import { MapView, type Basemap, type LayerVisibility, type RoadData, type ViewMode } from './components/MapView';
import { DetailsPanel } from './components/DetailsPanel';
import { PlotPopup, type PlotSummary } from './components/PlotPopup';
import { BoundaryEditor } from './components/BoundaryEditor';
import { ReviewPopup } from './components/ReviewPopup';
import { ZonePopup } from './components/ZonePopup';
import { LayersPanel } from './components/LayersPanel';
import { ZoneSummaryPanel, type CalcMode } from './components/ZoneSummaryPanel';
import { SearchBar, type SearchItem } from './components/SearchBar';
import { ImportDialog, type PendingImport } from './components/ImportDialog';
import { RefreshDialog, useRefresh } from './components/RefreshDialog';
import type { RefreshTarget } from './lib/refreshRun';
import { unpublishedEdits } from './lib/publish';
import { isCompactNow, useCompact } from './lib/useCompact';

interface MapData {
  plots: PlotsFC;
  zones: ZonesFC;
  boundary: BoundaryFC;
  roads: RoadData;
}

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };
/** width of the details panel at the right of the screen, with its margin (see .details-panel in styles.css) */
const DETAILS_WIDTH = 396;

type Popup =
  | { type: 'feature'; featureId: string; lngLat: [number, number] }
  | { type: 'zone'; zone: string; lngLat: [number, number] }
  | null;

async function loadMapData(): Promise<MapData> {
  const get = async <T,>(f: string): Promise<T> => {
    const r = await fetch(`${import.meta.env.BASE_URL}${project.dataDir}${f}`);
    if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
    return r.json();
  };
  // the road layers belong to the urban plan; a project without one has no such files
  const optional = (f: string) => (project.hasPlan ? get<FeatureCollection>(f).catch(() => EMPTY_FC) : Promise.resolve(EMPTY_FC));
  const { x, y } = config.geometryShiftMeters;
  const [plots, zones, boundary, areas, lines, labels] = await Promise.all([
    get<PlotsFC>('plots.geojson'),
    get<ZonesFC>('zones.geojson'),
    get<BoundaryFC>('boundary.geojson'),
    optional('roads.geojson'),
    optional('road_lines.geojson'),
    optional('road_labels.geojson'),
  ]);
  const shiftAny = (fc: FeatureCollection) => (x || y ? shiftFC(fc, x, y) : fc);
  return {
    plots: shiftCollection(plots, x, y),
    zones: shiftCollection(zones, x, y),
    boundary: shiftCollection(boundary, x, y),
    roads: { areas: shiftAny(areas), lines: shiftAny(lines), labels: shiftAny(labels) },
  };
}

/** Shift for road layers (points, lines, polygons). */
function shiftFC(fc: FeatureCollection, dxM: number, dyM: number): FeatureCollection {
  const lat0 = 45.79;
  const dLon = dxM / (111320 * Math.cos((lat0 * Math.PI) / 180));
  const dLat = dyM / 110574;
  const mv = (c: unknown): unknown => (typeof (c as number[])[0] === 'number' ? [(c as number[])[0] + dLon, (c as number[])[1] + dLat] : (c as unknown[]).map(mv));
  return {
    ...fc,
    features: fc.features.map((f) => ({
      ...f,
      geometry: { ...f.geometry, coordinates: mv((f.geometry as { coordinates: unknown }).coordinates) } as Feature['geometry'],
    })),
  };
}

export default function App() {
  const [data, setData] = useState<MapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const repo = useMemo(() => new LocalJsonRepository(), []);
  const own = useOwnership(repo);
  const doc = own.doc;

  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  // without an urban plan there are no roads, and the boundary is the zone outline: nothing to draw or dim
  const [layers, setLayers] = useState<LayerVisibility>({ plots: true, zones: true, roads: project.hasPlan, boundary: project.hasPlan, review: true, focus: project.hasPlan });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [basemap, setBasemap] = useState<Basemap>('satellite');
  const [viewMode, setViewMode] = useState<ViewMode>('plots');
  const [calcMode, setCalcMode] = useState<CalcMode>('area');
  /** phone or narrow window: panels and details are sheets from the bottom, one at a time, closed at first */
  const compact = useCompact();
  const [leftOpen, setLeftOpen] = useState(() => !isCompactNow());
  const [rightOpen, setRightOpen] = useState(() => !isCompactNow());
  const [pending, setPending] = useState<PendingImport | null>(null);
  const refresh = useRefresh();

  useEffect(() => {
    loadMapData().then(setData).catch((e) => setLoadError(String(e)));
  }, []);

  // turning the phone or resizing across the limit: wide shows both panels, narrow starts with the map alone
  const wasCompact = useRef(compact);
  useEffect(() => {
    if (wasCompact.current === compact) return;
    wasCompact.current = compact;
    setLeftOpen(!compact);
    setRightOpen(!compact);
  }, [compact]);

  /** Opens plot / zone details; on a phone they take the place of an open panel. */
  const showPopup = useCallback(
    (p: Popup) => {
      setPopup(p);
      if (compact && p) {
        setLeftOpen(false);
        setRightOpen(false);
      }
    },
    [compact],
  );
  /**
   * Room to leave free around what the map zooms to: the panels beside it and, when details are shown
   * (`sheet`), the details panel at the right - or the sheet below the map on a phone.
   */
  const padding = useCallback(
    (top: number, bottom: number, sheet = true) =>
      compact
        ? { top: Math.min(top, 90), bottom: sheet ? Math.round(window.innerHeight * 0.55) : bottom, left: 24, right: 24 }
        : { top, bottom, left: leftOpen ? 360 : 60, right: sheet ? DETAILS_WIDTH + 40 : rightOpen ? 360 : 60 },
    [compact, leftOpen, rightOpen],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
      if (e.key === 'Escape' && !typing) setPopup(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---------- shapes with the user's plot-number / boundary edits applied ----------
  const features = useMemo(() => (data && doc ? applyEdits(data.plots.features, doc.edits) : []), [data, doc]);
  const sourceById = useMemo(() => new Map((data?.plots.features ?? []).map((f) => [f.properties.id, f])), [data]);
  const areaCtx = useMemo(
    () =>
      data
        ? buildAreaContext(
            data.zones.features.map((f) => ({ zone: f.properties.zone, geometry: f.geometry })),
            data.boundary.features.map((f) => f.geometry),
          )
        : null,
    [data],
  );

  // ---------- indexes ----------
  const featureById = useMemo(() => new Map(features.map((f) => [f.properties.id, f])), [features]);
  const zoneByName = useMemo(() => new Map((data?.zones.features ?? []).map((f) => [f.properties.zone, f])), [data]);
  const zoneList = useMemo(() => (data?.zones.features ?? []).map((f) => f.properties), [data]);
  const mapPlotNumbers = useMemo(
    () => new Set(features.filter((f) => f.properties.kind === 'plot' && f.properties.plot_number).map((f) => f.properties.plot_number!)),
    [features],
  );
  /** plot number → feature ids, including review shapes assigned to it */
  const plotIndex = useMemo(() => {
    const m = new Map<string, string[]>();
    if (!data || !doc) return m;
    for (const f of features) {
      const r = resolveFeature(f.properties, doc.reviews);
      if (r.kind === 'plot') m.set(r.plotNumber, [...(m.get(r.plotNumber) ?? []), f.properties.id]);
    }
    return m;
  }, [data, doc]);

  const stats = useMemo(
    () => (data && doc ? computeZoneStats(features.map((f) => f.properties), doc, zoneList.map((z) => z.zone)) : {}),
    [data, doc, zoneList],
  );

  // ---------- map sources with derived display properties ----------
  const plotsFC = useMemo<FeatureCollection>(() => {
    if (!data || !doc) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: features.map((f): Feature => {
        const r = resolveFeature(f.properties, doc.reviews);
        const props = { id: f.properties.id, kind: f.properties.kind } as Record<string, unknown>;
        if (r.kind === 'plot') Object.assign(props, { _status: displayStatus(getRecord(doc, r.plotNumber)), _label: r.plotNumber, _res: r.fromReview ? 'plot' : 'none' });
        else if (r.kind === 'unresolved') Object.assign(props, { _status: 'no_data', _label: t.review.title, _res: 'unresolved' });
        else Object.assign(props, { _status: 'no_data', _label: '', _res: 'not_plot' });
        return { type: 'Feature', geometry: f.geometry, properties: props };
      }),
    };
  }, [data, doc]);

  const zonesFC = useMemo<FeatureCollection>(() => {
    if (!data) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: data.zones.features.map((f): Feature => {
        const s = stats[f.properties.zone];
        const pct = s ? (calcMode === 'area' ? s.pctArea : s.pctCount) : null;
        const label = viewMode === 'zones' ? `${f.properties.zone}\n${fmtPct(pct)}` : f.properties.zone;
        return { type: 'Feature', geometry: f.geometry, properties: { ...f.properties, _band: zoneBand(pct), _label: label } };
      }),
    };
  }, [data, stats, calcMode, viewMode]);

  // first view: the plan area; without a plan every plot of the project, so its neighbouring plots are in
  // view as well - but not the plots that are on the map only to show what lies around them
  const initialBounds = useMemo<BBox | null>(
    () =>
      data
        ? bboxOf(
            project.hasPlan
              ? data.boundary.features.map((f) => f.geometry)
              : data.plots.features.filter((f) => !f.properties.context).map((f) => f.geometry),
          )
        : null,
    [data],
  );

  // ---------- navigation ----------
  const fit = useCallback(
    (geoms: PlotGeometry[], maxZoom = 19) => {
      if (!map) return;
      const b = bboxOf(geoms);
      map.fitBounds(b, { padding: padding(110, 60), maxZoom, duration: 900 });
    },
    [map, padding],
  );

  const openFeature = useCallback(
    (featureId: string, fly: boolean) => {
      const f = featureById.get(featureId);
      if (!f) return;
      if (fly) fit([f.geometry]);
      showPopup({ type: 'feature', featureId, lngLat: interiorPoint(f.geometry) });
    },
    [featureById, fit, showPopup],
  );

  const openPlotNumber = useCallback(
    (pn: string) => {
      const ids = plotIndex.get(pn) ?? [];
      const feats = ids.map((id) => featureById.get(id)!).filter(Boolean);
      if (!feats.length) return;
      fit(feats.map((f) => f.geometry));
      const main = feats.find((f) => f.properties.kind === 'plot') ?? feats[0];
      showPopup({ type: 'feature', featureId: main.properties.id, lngLat: interiorPoint(main.geometry) });
    },
    [plotIndex, featureById, fit, showPopup],
  );

  const openZone = useCallback(
    (zone: string, fly = true) => {
      const z = zoneByName.get(zone);
      if (!z) return;
      if (fly) fit([z.geometry], 18);
      showPopup({ type: 'zone', zone, lngLat: interiorPoint(z.geometry) });
    },
    [zoneByName, fit, showPopup],
  );

  // ---------- search ----------
  const searchItems = useMemo<SearchItem[]>(() => {
    if (!data || !doc) return [];
    const items: SearchItem[] = [];
    for (const pn of [...plotIndex.keys()].sort(sortPlotNumbers)) {
      const rec = getRecord(doc, pn);
      const owners = rec.owners.map((o) => o.name).filter(Boolean);
      items.push({
        key: `p:${pn}`,
        label: pn,
        sub: [t.search.plot, t.status[displayStatus(rec)], owners.join(', ')].filter(Boolean).join(' · '),
        haystack: `${pn} ${owners.join(' ')}`,
        target: { type: 'plot', plotNumber: pn },
      });
    }
    for (const f of features) {
      const p = f.properties;
      if (p.kind !== 'review' || doc.reviews[p.id]) continue;
      items.push({
        key: `r:${p.id}`,
        label: p.id,
        sub: `${t.search.needsReview}${p.candidates.length ? ` · ${t.search.candidates} ${p.candidates.join(', ')}` : ''}`,
        haystack: `${p.id} ${p.candidates.join(' ')}`,
        target: { type: 'review', featureId: p.id },
      });
    }
    return items;
  }, [data, doc, plotIndex]);

  // ---------- popup content ----------
  const plotSummary = (pn: string): PlotSummary => {
    const zones = new Map<string, number>();
    let area = 0;
    let areaInUpu = 0;
    const reviewIds: string[] = [];
    // the cadastre figures apply only while the plot is exactly its official parcel
    const ids = plotIndex.get(pn) ?? [];
    const only = ids.length === 1 ? featureById.get(ids[0])!.properties : null;
    const official = only && only.plot_number === pn && !doc?.edits[only.id] ? only : null;
    for (const id of ids) {
      const p = featureById.get(id)!.properties;
      area += p.area_m2;
      areaInUpu += p.area_in_upu_m2;
      if (p.kind === 'review') reviewIds.push(id);
      for (const z of p.zones) zones.set(z.zone, (zones.get(z.zone) ?? 0) + z.overlap_m2);
    }
    return {
      plotNumber: pn,
      area,
      areaInUpu,
      reviewIds,
      zones: [...zones].map(([zone, overlap]) => ({ zone, overlap })),
      registeredArea: official?.registered_area_m2 ?? null,
      municipality: official?.municipality ?? null,
    };
  };

  // ---------- shape edits: plot number and boundary ----------
  const now = () => new Date().toISOString();
  const plotNumberOf = (p: PlotProps) => {
    const r = resolveFeature(p, doc?.reviews ?? {});
    return r.kind === 'plot' ? r.plotNumber : null;
  };
  const checkNumber = (featureId: string, from: string) => (to: string) =>
    checkRename(features.map((f) => f.properties), doc!, featureId, from, to, plotNumberOf);

  /** Changes the plot number of one shape. Returns false if refused. */
  const renameShape = (featureId: string, from: string, to: string): boolean => {
    if (!doc || from === to) return true;
    const chk = checkNumber(featureId, from)(to);
    if (!chk.ok) return false;
    const move = chk.moveRecord ? { from, to } : null;
    const p = featureById.get(featureId)!.properties;
    if (p.kind === 'review') {
      own.setResolution(featureId, { type: 'plot', plotNumber: to, resolvedAt: now() });
      if (move) own.saveFeatureEdits({}, move);
    } else {
      const original = sourceById.get(featureId)!.properties.plot_number;
      const next: FeatureEdit = { ...doc.edits[featureId], editedAt: now() };
      if (to === original) delete next.plotNumber;
      else next.plotNumber = to;
      own.saveFeatureEdits({ [featureId]: next.plotNumber || next.geometry ? next : null }, move);
    }
    return true;
  };

  const savePlotForm = (featureId: string, from: string, rec: PlotRecord, to: string) => {
    if (!doc) return;
    const chk = checkNumber(featureId, from)(to);
    if (!chk.ok) return;
    const keepExisting = to !== from && !chk.moveRecord && !!doc.plots[to]; // merging into a plot that has data: keep its data
    if (!renameShape(featureId, from, to)) return;
    if (!keepExisting) own.updatePlot(to, rec);
  };

  const saveBoundaries = (changes: Record<string, Polygon>) => {
    if (!doc || !areaCtx) return;
    const out: Record<string, FeatureEdit> = {};
    for (const [id, g] of Object.entries(changes)) out[id] = { ...doc.edits[id], geometry: g, ...measure(g, areaCtx), editedAt: now() };
    if (Object.keys(out).length) own.saveFeatureEdits(out);
    setEditingId(null);
  };

  const resetBoundary = (id: string) => {
    const prev = doc?.edits[id];
    if (!prev) return;
    const rest: FeatureEdit = { editedAt: now() };
    if (prev.plotNumber) rest.plotNumber = prev.plotNumber;
    own.saveFeatureEdits({ [id]: rest.plotNumber ? rest : null });
  };

  const startBoundaryEdit = (id: string) => {
    const ids = [id, ...cornerNeighbours(id, features.map((f) => ({ id: f.properties.id, geometry: f.geometry })))];
    if (map) {
      const b = bboxOf(ids.map((x) => featureById.get(x)!.geometry));
      map.fitBounds(b, { padding: padding(230, 50, false), maxZoom: 19.5, duration: 700 });
    }
    setEditingId(id);
  };

  const shapeInfo = (id: string) => {
    const src = sourceById.get(id)!.properties;
    const e = doc?.edits[id];
    return {
      originalNumber: src.plot_number,
      numberEdited: !!e?.plotNumber,
      boundaryEditedAt: e?.geometry ? e.editedAt : null,
      originalArea: src.area_m2,
    };
  };

  let popupContent: JSX.Element | null = null;
  let selectedFeatureIds: string[] = [];
  let selectedZone: string | null = null;
  if (popup && data && doc && !editingId) {
    if (popup.type === 'zone') {
      selectedZone = popup.zone;
      const z = zoneByName.get(popup.zone);
      const s = stats[popup.zone];
      if (z && s) popupContent = <ZonePopup zone={z.properties as ZoneProps} stats={s} onPlotClick={openPlotNumber} onReviewClick={(id) => openFeature(id, true)} />;
    } else {
      const f = featureById.get(popup.featureId);
      if (f) {
        const p: PlotProps = f.properties;
        const r = resolveFeature(p, doc.reviews);
        if (r.kind === 'plot') {
          selectedFeatureIds = plotIndex.get(r.plotNumber) ?? [p.id];
          popupContent = (
            <PlotPopup
              key={`${p.id}:${r.plotNumber}`}
              plot={plotSummary(r.plotNumber)}
              record={getRecord(doc, r.plotNumber)}
              shape={shapeInfo(p.id)}
              openedFromReview={r.fromReview ? p.id : undefined}
              onUndoReview={r.fromReview ? () => own.setResolution(p.id, null) : undefined}
              checkNumber={checkNumber(p.id, r.plotNumber)}
              onSave={(rec, to) => savePlotForm(p.id, r.plotNumber, rec, to)}
              onZoneClick={(z) => openZone(z)}
              onEditBoundary={() => startBoundaryEdit(p.id)}
              onResetBoundary={() => resetBoundary(p.id)}
              onResetNumber={() => {
                const orig = sourceById.get(p.id)!.properties.plot_number;
                if (orig) renameShape(p.id, r.plotNumber, orig);
              }}
            />
          );
        } else {
          selectedFeatureIds = [p.id];
          popupContent = (
            <ReviewPopup
              key={p.id}
              feature={p}
              resolution={doc.reviews[p.id]}
              mapPlotNumbers={mapPlotNumbers}
              onResolve={(res) => own.setResolution(p.id, res)}
              onZoneClick={(z) => openZone(z)}
              onEditBoundary={() => startBoundaryEdit(p.id)}
              boundaryEditedAt={shapeInfo(p.id).boundaryEditedAt}
              onResetBoundary={() => resetBoundary(p.id)}
            />
          );
        }
      }
    }
  }

  const hiddenFeatureIds = useMemo(
    () => (editingId ? [editingId, ...cornerNeighbours(editingId, features.map((f) => ({ id: f.properties.id, geometry: f.geometry })))] : []),
    [editingId, features],
  );

  const statusCounts = useMemo(() => {
    const c: Record<string, number> = { owned: 0, negotiating: 0, not_owned: 0, city: 0, no_data: 0 };
    if (doc) for (const pn of plotIndex.keys()) c[displayStatus(getRecord(doc, pn))]++;
    return c;
  }, [doc, plotIndex]);
  const reviewOpen = useMemo(
    () => (data && doc ? features.filter((f) => f.properties.kind === 'review' && !doc.reviews[f.properties.id]).length : 0),
    [data, doc],
  );

  /** On a phone only one sheet is open at a time: a panel replaces the other panel and the details. */
  const togglePanel = (side: 'left' | 'right') => {
    const open = side === 'left' ? !leftOpen : !rightOpen;
    if (compact) {
      setLeftOpen(side === 'left' && open);
      setRightOpen(side === 'right' && open);
      if (open) setPopup(null);
    } else if (side === 'left') setLeftOpen(open);
    else setRightOpen(open);
  };
  /**
   * The details cover part of the map - the lower half on a phone, the right side otherwise.
   * If the clicked spot would end up under them, the map moves it into the part that stays visible.
   */
  const bringAboveSheet = (ll: maplibregl.LngLat) => {
    if (!map) return;
    if (compact) return void map.easeTo({ center: [ll.lng, ll.lat], offset: [0, -Math.round(window.innerHeight * 0.22)], duration: 350 });
    const over = map.project(ll).x - (window.innerWidth - DETAILS_WIDTH - 80);
    if (over > 0) map.panBy([over, 0], { duration: 350 });
  };

  // ---------- refresh ownership from the land registry ----------
  /** Plots that can be checked: exactly one shape, and that shape is an official parcel with an OSS parcel id. */
  const refreshPlan = useMemo(() => {
    const targets: RefreshTarget[] = [];
    const uncheckable: string[] = [];
    for (const pn of [...plotIndex.keys()].sort(sortPlotNumbers)) {
      const ids = plotIndex.get(pn)!;
      const src = ids.length === 1 ? sourceById.get(ids[0])?.properties : undefined;
      if (src && src.kind === 'plot' && src.plot_number && src.oss_parcel_id && src.cadastral_ref)
        targets.push({ plotNumber: pn, parcelId: src.oss_parcel_id, identity: { plotNumber: src.plot_number, municipalityRegNum: src.cadastral_ref.split('-')[0] } });
      else uncheckable.push(pn);
    }
    return { targets, uncheckable };
  }, [plotIndex, sourceById]);

  /** Deployed site: how much of the browser's data is not published (for the one-line note in the menu). */
  const publishedDoc = repo.publishState().published;
  const canPublish = repo.publishState().canPublish;
  const unpublished = useMemo(() => {
    if (!doc || !canPublish || !publishedDoc) return null;
    const u = unpublishedEdits(doc, publishedDoc);
    return u.plots.length + u.shapes;
  }, [doc, canPublish, publishedDoc]);

  // ---------- import ----------
  const onImportFile = async (file: File) => {
    if (!doc) return;
    try {
      const res = await readImportFile(file);
      if (res.kind === 'json') setPending({ kind: 'json', fileName: file.name, doc: normalizeDoc(res.data) });
      else setPending({ kind: 'rows', fileName: file.name, report: buildImport(res.rows, new Set(plotIndex.keys()), doc) });
    } catch (e) {
      setPending({ kind: 'error', fileName: file.name, message: e instanceof Error ? e.message : String(e) });
    }
  };
  const applyImport = () => {
    if (pending?.kind === 'rows') own.mergePlots(pending.report.records);
    if (pending?.kind === 'json') own.replaceAll(pending.doc);
    setPending(null);
  };

  if (loadError) return <div className="splash error">{`${t.app.loadError}: ${loadError}`}</div>;
  if (!data || !doc || !initialBounds) return <div className="splash">{t.app.loading}</div>;

  return (
    <div className={`app${!compact && rightOpen ? ' zones-open' : ''}${!compact && popup && popupContent ? ' details-open' : ''}`}>
      <MapView
        plots={plotsFC}
        zones={zonesFC}
        boundary={data.boundary}
        roads={data.roads}
        hiddenFeatureIds={hiddenFeatureIds}
        initialBounds={initialBounds}
        layers={layers}
        basemap={basemap}
        viewMode={viewMode}
        selectedFeatureIds={selectedFeatureIds}
        selectedZone={selectedZone}
        compact={compact}
        onPlotClick={(id, ll) => {
          if (editingId) return;
          showPopup({ type: 'feature', featureId: id, lngLat: [ll.lng, ll.lat] });
          bringAboveSheet(ll);
        }}
        onZoneClick={(z, ll) => {
          if (editingId) return;
          showPopup({ type: 'zone', zone: z, lngLat: [ll.lng, ll.lat] });
          bringAboveSheet(ll);
        }}
        onBackgroundClick={() => {
          if (editingId) return;
          setPopup(null);
          if (compact) {
            setLeftOpen(false);
            setRightOpen(false);
          }
        }}
        onReady={(m) => {
          setMap(m);
          if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = m; // for automated UI checks
        }}
      />

      <SearchBar
        items={searchItems}
        onSelect={(i) => (i.target.type === 'plot' ? openPlotNumber(i.target.plotNumber) : openFeature(i.target.featureId, true))}
      />

      <LayersPanel
        open={leftOpen}
        onToggleOpen={() => togglePanel('left')}
        layers={layers}
        onLayers={setLayers}
        basemap={basemap}
        onBasemap={setBasemap}
        viewMode={viewMode}
        onViewMode={setViewMode}
        statusCounts={statusCounts}
        reviewOpen={reviewOpen}
        hasReview={features.some((f) => f.properties.kind === 'review')}
        persistence={own.persistence}
        saveError={own.error}
        onExportJson={() => exportJson(doc)}
        onExportGeojson={() => exportGeojson(features, doc)}
        onExportExcel={() =>
          exportExcel(
            doc,
            features.map((f) => f.properties),
            zoneList.map((z) => stats[z.zone]).filter(Boolean),
            Object.fromEntries(zoneList.map((z) => [z.zone, t.landuse[z.landuse_code] ?? z.landuse_code])),
          )
        }
        onImportFile={onImportFile}
        onRefreshOwnership={() => {
          refresh.begin(refreshPlan.targets, refreshPlan.uncheckable, repo.publishState().diverged);
          if (compact) setLeftOpen(false); // on a phone the progress is shown over the map, not over the menu
        }}
        refreshBusy={refresh.busy}
        registryCheckedAt={doc.registryCheckedAt}
        unpublished={unpublished}
      />

      <ZoneSummaryPanel
        open={rightOpen}
        onToggleOpen={() => togglePanel('right')}
        zones={zoneList}
        stats={stats}
        calcMode={calcMode}
        onCalcMode={setCalcMode}
        selectedZone={selectedZone}
        onZoneClick={(z) => openZone(z)}
      />

      {own.notice && (
        <div className="toast" onClick={own.dismissNotice}>
          {own.notice}
        </div>
      )}

      {map && popup && popupContent && (
        <DetailsPanel sheet={compact} onClose={() => setPopup(null)}>
          {popupContent}
        </DetailsPanel>
      )}

      {map && editingId && featureById.get(editingId) && (
        <BoundaryEditor
          key={editingId}
          map={map}
          targetId={editingId}
          label={plotNumberOf(featureById.get(editingId)!.properties) ?? editingId}
          features={features.map((f) => ({ id: f.properties.id, geometry: f.geometry as Polygon }))}
          areaOf={areaOf}
          originalArea={sourceById.get(editingId)!.properties.area_m2}
          onSave={saveBoundaries}
          onCancel={() => setEditingId(null)}
        />
      )}

      {pending && <ImportDialog pending={pending} onApply={applyImport} onClose={() => setPending(null)} />}

      <RefreshDialog r={refresh} doc={doc} persistence={own.persistence} saveError={own.error} repo={repo} onApply={own.applyRefresh} />
    </div>
  );
}
