import type { DisplayStatus } from './types';
import { project } from './project';

/** All tunable settings in one place. What differs between the projects is set in project.ts. */
export const config = {
  /**
   * Constant shift applied to all geometry when it is loaded, in metres (x = east, y = north).
   * The plots are the official cadastral parcels and the plan layers are already in that frame, so 0 / 0.
   */
  geometryShiftMeters: { x: 0, y: 0 },

  /** Owners that count as "us", their OIBs, and the plots set by hand - per project, see project.ts. */
  ourOwners: project.ourOwners,
  ourOwnerOibs: project.ourOwnerOibs,
  protectedPlots: project.protectedPlots,

  /** "Refresh ownership": pause between two plots, in milliseconds. */
  refreshPauseMs: 1500,
  /** localStorage key for the refresh token (the secret /api/oss-parcel asks for); the same for every project. */
  refreshTokenKey: 'upu-precko-zapad.refreshToken',

  /** Owners that are the city (Zagreb, Trogir): a plot that is not ours and has no other owner is shown as city-owned. */
  cityOwners: project.cityOwners,
  /** Owners that are the State (Republic of Croatia): shown like the city's plots. */
  stateOwners: project.stateOwners,

  /** Plot fill colours: by ownership status, plus "city" for plots owned by the city. */
  statusColors: {
    owned: '#22c55e',
    negotiating: '#facc15',
    not_owned: '#ef4444',
    city: '#60a5fa',
    no_data: '#94a3b8',
  } as Record<DisplayStatus, string>,

  /** Zone outline and zone name plate. */
  zoneLineColor: '#0f172a',

  /** "Needs review" shapes: orange hatch. */
  reviewColor: '#fb923c',

  /** Zone colouring in "Zone % owned" mode. pct >= green → green, pct >= yellow → yellow, else red. */
  zoneThresholds: { green: 0.8, yellow: 0.4 },
  zoneBandColors: { green: '#22c55e', yellow: '#facc15', red: '#ef4444', none: '#64748b' },

  /** UPU land-use colours, taken from the plan PDF (M1 and M2 share one colour there). */
  landuseColors: {
    M1: '#ffdf7f',
    M2: '#ffdf7f',
    D4: '#ff9f7f',
    Z1: '#9fff7f',
    IS: '#fafafa',
  } as Record<string, string>,

  plotFillOpacity: 0.45,
  /** How strongly the land outside the UPU boundary is darkened (0 = not at all). Parcels stay whole and clickable. */
  outsideDimOpacity: 0.5,
  zoneFillOpacity: 0.55,
  plotLabelMinZoom: 17,
  maxZoom: 21,

  basemaps: {
    satellite: {
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
    dark: {
      // keyless; CARTO's dark tiles now require an API key
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      maxzoom: 16,
      attribution: 'Basemap © Esri, HERE, Garmin, © OpenStreetMap contributors',
    },
  },
  glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
  font: ['Noto Sans Medium'],

  /** localStorage key for the browser copy of the ownership data (one per project). */
  storageKey: project.storageKey,
  /** localStorage key: which published version the browser copy was made from (see LocalJsonRepository). */
  storageBaseKey: project.storageBaseKey,
};

/**
 * Style of the small colour box of a status in a legend: the status colour, or an empty box in a project
 * where plots without data are not coloured (fillNoData in project.ts).
 */
export const statusSwatch = (s: DisplayStatus): { background: string; boxShadow?: string } =>
  s === 'no_data' && !project.fillNoData
    ? { background: 'transparent', boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.75)' }
    : { background: config.statusColors[s] };

export type Band = 'green' | 'yellow' | 'red' | 'none';

export function zoneBand(pct: number | null, t = config.zoneThresholds): Band {
  if (pct === null) return 'none';
  if (pct >= t.green) return 'green';
  if (pct >= t.yellow) return 'yellow';
  return 'red';
}
