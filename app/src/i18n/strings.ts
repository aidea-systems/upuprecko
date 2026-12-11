import { project } from '../project';

/**
 * Every user-visible string. To translate to Croatian, copy this file,
 * translate the values and change `locale` to 'hr-HR'.
 *
 * The wording below is for a project with an urban plan (UPU Prečko-zapad). What another project calls
 * differently is in PROJECT_WORDING at the end of the file.
 */
const base = {
  locale: 'en-GB',

  app: {
    title: project.title,
    subtitle: 'Plot ownership',
    loading: 'Loading map data…',
    close: 'Close',
    loadError: 'Could not load data',
  },

  /** the start screen with one button per project (the names of the projects are in lib/projects.ts) */
  projects: {
    choose: 'Choose a project',
    all: 'Projects',
    pending: 'This project is being prepared.',
  },

  search: {
    placeholder: 'Search by plot number or owner',
    noResults: 'No matches',
    plot: 'Plot',
    owner: 'Owner',
    needsReview: 'Needs review',
    candidates: 'candidates',
    clear: 'Clear search',
  },

  layers: {
    title: 'Map layers',
    menu: 'Menu',
    lines: 'Lines on the map',
    plots: 'Plots',
    zones: 'Zones',
    boundary: 'UPU boundary',
    roads: 'Roads (UPU plan)',
    review: 'Needs review',
    focus: 'Dim outside UPU',
    zoneBorder: 'Zone border (UPU plan)',
    roadArea: 'Road area (UPU)',
    roadCarriageway: 'Carriageway / kerb',
    roadEdge: 'Road edge, parking, crossings',
    basemap: 'Basemap',
    satellite: 'Satellite',
    dark: 'Dark',
    colourBy: 'Colour by',
    viewPlots: 'Plot status',
    viewZones: 'Zone % owned',
    viewLanduse: 'UPU land use',
    legend: 'Legend',
    hintPlots: 'Click a plot to open it.',
    hintZones: 'Click a zone to see its plots.',
    zoneBands: (green: string, yellow: string) => [`≥ ${green}`, `${yellow} – ${green}`, `< ${yellow}`, 'no plots with data'],
    collapse: 'Collapse panel',
    expand: 'Expand panel',
  },

  status: {
    owned: 'Owned',
    negotiating: 'Negotiating',
    not_owned: 'Not owned',
    state: 'State owned',
    city: 'State / City of Zagreb',
    no_data: 'No data',
  },

  landuse: {
    M1: 'Mixed use – mainly residential',
    M2: 'Mixed use – mainly business',
    D4: 'Public use – preschool',
    Z1: 'Public green area',
    IS: 'Infrastructure',
  } as Record<string, string>,

  plot: {
    title: 'Plot information',
    plotNumber: 'Plot number',
    zone: 'Zone',
    noZone: 'outside zones (road)',
    outsideUpu: 'outside the UPU area',
    area: 'Area (m²)',
    inUpu: 'in UPU',
    registered: '(cadastre)',
    fromBorders: 'by its borders:',
    municipality: (ko: string) => `k.o. ${ko}`,
    status: 'Status',
    owners: 'Owners',
    ourShare: 'Our share %',
    contact: 'Contact',
    notes: 'Notes',
    lastUpdated: 'Last updated',
    never: '—',
    empty: '—',
    edit: 'Edit',
    save: 'Save',
    cancel: 'Cancel',
    addOwner: '+ Add owner',
    remove: 'Remove',
    ownerName: 'Name',
    ownerShare: 'Share',
    shareHint: 'Shares as fractions (1/2), decimals (0.5) or percent (50%).',
    ourShareHint: 'Our share of this plot: 1, 1/2, 0.5 or 50%.',
    fromOwners: (v: string) => `From the owners above (our companies): ${v}`,
    useFromOwners: 'Use',
    shareFromStatus: 'assumed 100 % because status is Owned',
    sharesSum: (sum: string) => `Owner shares add up to ${sum}, not 1.`,
    invalidShare: (v: string) => `"${v}" is not a valid share.`,
    shareUnknown: 'share not known',
    ourShareInvalid: 'Our share must be a number between 0 and 1 (e.g. 1/2 or 50%).',
    includesReview: (ids: string) => `Includes resolved review shape(s): ${ids}`,
    resolvedFrom: (id: string) => `This shape was ${id}, assigned to this plot number.`,
    undoAssignment: 'Undo assignment',
    numberEmpty: 'Plot number cannot be empty.',
    numberBothHaveData: (from: string, to: string) =>
      `Both ${from} and ${to} already have ownership data. Clear one of them first – nothing is overwritten.`,
    numberMerge: (to: string) =>
      `${to} is already used by another shape – both shapes will be treated as one plot. If ${to} already has ownership data, that data is kept.`,
    numberMoves: (from: string, to: string) => `Ownership data moves from ${from} to ${to}.`,
    numberOriginal: (n: string) => `original: ${n}`,
    boundary: 'Boundary',
    editBoundary: 'Configure borders on map',
    boundaryEdited: (d: string) => `Boundary edited ${d} – areas recalculated`,
    originalArea: (a: string) => `original area ${a}`,
    resetBoundary: 'Reset to original boundary',
    resetNumber: 'Reset to original number',
    registry: 'Land registry',
    lrUnit: (n: string) => `ZK uložak ${n}`,
    lastEntry: (z: string) => `last entry ${z}`,
    checkedOn: (d: string) => `checked on ${d}`,
    plumbs: 'Pending registration:',
    plumbsHint: 'A registration was pending (plomba) when the land registry was checked – the owners may be about to change.',
  },

  editor: {
    title: (n: string) => `Editing borders of ${n}`,
    help: 'Drag a corner to move it · click a ＋ to add a corner · right-click a corner to delete it · hold Alt to stop snapping',
    snap: 'Snap to nearby corners',
    linked: 'Move shared corners with neighbours',
    linkedInfo: (n: number) => `${n} neighbouring shape(s) share corners with this plot`,
    area: 'Area',
    was: 'was',
    undo: 'Undo',
    cancel: 'Cancel',
    save: 'Save borders',
    selfIntersects: (id: string) => `The border of ${id} crosses itself – fix it before saving.`,
    tooFew: 'A shape needs at least 3 corners.',
    alsoChanges: (ids: string) => `Also changes: ${ids}`,
  },

  review: {
    title: 'Needs review',
    shape: 'Shape',
    area: 'Area (m²)',
    zone: 'Zone',
    candidates: 'Candidate plot numbers',
    noCandidates: 'none found in the shape',
    reason: 'Reason',
    excluded: 'Excluded from % owned until resolved.',
    assignTitle: 'Resolve',
    assignTo: (n: string) => `Assign ${n}`,
    otherNumber: 'Other plot number',
    assign: 'Assign',
    notPlot: 'Not a plot (road)',
    notOnMap: 'not on the map as its own plot',
    onMap: 'also on the map',
    resolvedNotPlot: 'Marked as not a plot (road). Not counted in any zone.',
    undo: 'Undo',
  },

  zone: {
    title: 'Zone',
    landuse: 'Land use',
    area: 'Zone area',
    pctByArea: 'Owned by area',
    pctByCount: 'Owned by count',
    perStatus: 'Plots per status',
    notOwned: 'Plots still not owned',
    allPlots: 'All plots in this zone',
    inZone: 'in zone',
    playground: 'Playground',
    excluded: (area: string, n: number) => `${area} in ${n} shape(s) needs review – excluded from %`,
    notPlot: (area: string) => `${area} marked as road – not counted`,
    none: 'None',
    noPlots: 'No plots in this zone.',
  },

  summary: {
    title: 'Zone summary',
    zones: 'Zones',
    byArea: 'By area',
    byCount: 'By count',
    whole: 'Whole UPU',
    excluded: (area: string) => `${area} needs review (excluded)`,
    plots: (n: number) => `${n} plots`,
  },

  data: {
    title: 'Data',
    exportJson: 'Export JSON',
    exportExcel: 'Export Excel',
    exportGeojson: 'Export plots GeoJSON',
    import: 'Import…',
    exportImport: 'Export / import',
    lastUpdated: (when: string) => `Last updated: ${when}`,
    never: 'never',
    savedFile: `Saved to ${project.ownershipFile}`,
    savedBrowser: 'Saved in this browser only – use Export JSON to keep a copy',
    unpublished: (n: number) => `${n} edit(s) saved in this browser only – Update publishes them`,
    saveFailed: 'Saving failed',
    conflict: 'The data file was changed elsewhere (another tab or an import). Reload the page – your last change was NOT saved.',
    newerInBrowser: 'This browser had newer changes than the file; they were kept and written back.',
    newerPublished: 'The published data is newer than the copy saved in this browser, so the published data is shown.',
  },

  import: {
    title: 'Import',
    rowsRead: (n: number) => `${n} rows read.`,
    toApply: (n: number) => `${n} plots will be updated.`,
    unknownPlots: 'Plot numbers that do not exist on the map (rows skipped)',
    errors: 'Errors (rows skipped)',
    warnings: 'Warnings',
    row: 'Row',
    apply: (n: number) => `Apply ${n}`,
    cancel: 'Cancel',
    nothing: 'Nothing to import.',
    noPlotColumn: 'No "plot number" column found. Expected columns: plot number, status, owners, shares, notes.',
    missingPlotNumber: 'Empty plot number',
    badStatus: (v: string) => `Unknown status "${v}" (use owned, negotiating, not owned, state owned, no data)`,
    shareCountMismatch: (o: number, s: number) => `${o} owner(s) but ${s} share(s)`,
    duplicateRow: (first: number) => `Same plot number as row ${first}; this row wins`,
    jsonReplace: (p: number, r: number, e: number) =>
      `This JSON file replaces ALL data: ${p} plot records, ${r} review resolutions and ${e} edited shapes.`,
    replace: 'Replace all',
    readError: 'Could not read the file',
  },

  refresh: {
    title: 'Update from the land registry',
    button: 'Update',
    buttonBusy: 'Updating…',
    buttonHint: 'Checks every plot against the land registry (oss.uredjenazemlja.hr) and shows what changed before anything is saved.',
    // token
    tokenIntro: (n: number, minutes: number) =>
      `Checks the owners of ${n} plots in the land registry, one plot after another (about ${minutes} min). Nothing is saved until you confirm the changes.`,
    tokenLabel: 'Refresh token',
    tokenHint: 'The secret set as REFRESH_TOKEN on the server. It is kept in this browser.',
    tokenRejected: 'The token was not accepted. Enter it again.',
    start: 'Start',
    // progress
    progress: (done: number, total: number) => `${done}/${total}`,
    current: (pn: string) => `checking plot ${pn}`,
    waiting: 'starting…',
    failedSoFar: (n: number) => `${n} failed`,
    cancel: 'Cancel',
    // why a plot failed
    failNetwork: 'No connection to the refresh service.',
    failTimeout: 'The refresh service did not answer in time.',
    failUnexpected: 'The refresh service gave an unexpected answer.',
    failServer: (status: number) => `The refresh service answered with an error (HTTP ${status}).`,
    failUpstream: (stage: string, detail: string) => `The registry did not answer properly (${stage}: ${detail}).`,
    failNotAllowed: 'The server does not know this parcel – the site has to be built and deployed again.',
    // why the whole run stopped
    stopNotConfigured: 'The refresh service is switched off: REFRESH_TOKEN is not set on the server.',
    stopUnavailable: 'This site has no refresh service (/api/oss-parcel did not answer).',
    stopCancelled: 'Stopped before the end.',
    notChecked: (n: number) => `${n} plot(s) were not checked.`,
    // review
    summary: (checked: number) => `${checked} plot(s) checked against the land registry.`,
    changed: 'Changed',
    flagged: 'Needs a look – no change proposed',
    failed: 'Failed',
    unchanged: 'Unchanged',
    unchangedInfo: (n: number) => `${n} plot(s) match the land registry. Only the ZK uložak, the last Z number and the date of the check are stored for them.`,
    retryFailed: 'Retry failed',
    byHand: 'edited by hand',
    byHandHint: 'This record was set by hand on purpose. Tick it only if the land registry should replace it.',
    notOnePlot: 'Not a single official parcel on the map – cannot be checked.',
    unlistedOibs: 'These owners match our company names, but their OIB is not in ourOwnerOibs (src/project.ts):',
    nothingToApply: 'Nothing to save.',
    apply: (changes: number, publish: boolean) => (changes ? `Apply ${changes} change(s)` : 'Confirm') + (publish ? ' and publish' : ''),
    notComplete: 'The run did not go through every plot, so "Last updated" will not change.',
    willPublish: 'Confirming publishes the data for everyone.',
    close: 'Close',
    discard: 'Discard',
    // after Apply
    applied: (changes: number, unchanged: number) => `${changes} plot(s) updated; the check was noted on ${unchanged} unchanged plot(s).`,
    remindBrowser: `The data is saved in this browser only. To publish it: Export JSON, replace app/${project.ownershipFile} with that file, commit and push.`,
    remindFile: `The data is saved to ${project.ownershipFile}. Commit and push the file to publish it.`,
    // differences between the stored record and the land registry
    ownerAdded: (name: string, share: string) => `New owner: ${name} (${share})`,
    ownerRemoved: (name: string, share: string) => `No longer an owner: ${name} (was ${share})`,
    shareChanged: (name: string, from: string, to: string) => `${name}: share ${from} → ${to}`,
    ourShareChanged: (from: string, to: string) => `Our share: ${from} → ${to}`,
    statusChanged: (from: string, to: string) => `Status: ${from} → ${to}`,
    noShare: 'not entered',
    // reasons why no change is proposed
    flagPlotNumber: (got: string, want: string) => `The registry returns plot ${got} for this parcel; the map has ${want} (split or renumbered?).`,
    flagMunicipality: (got: string, want: string) => `The registry returns cadastral municipality ${got}; the map has ${want}.`,
    flagNoUnit: 'The cadastre links this parcel to no land-registry unit (ZK uložak).',
    flagCondominiums: 'Condominium ownership (etažno vlasništvo) – shares cannot be read automatically.',
    flagNoShares: 'The land-registry unit lists no ownership shares.',
    flagSubShares: (d: string) => `"${d}" has sub-shares or a pre-registration (predbilježba).`,
    flagShareUnreadable: (d: string) => `"${d}" has no readable share.`,
    flagNoOwner: (d: string) => `"${d}" names no owner.`,
    flagMixed: (d: string) => `"${d}" is held jointly by one of our companies and somebody else.`,
    flagSum: (sum: string) => `The shares add up to ${sum}, not 1.`,
    // notes shown with a plot
    notePlumbs: (list: string) => `Pending registration (plomba): ${list}`,
    noteNotHarmonized: 'Cadastre and land registry are not harmonised for this parcel.',
    noteAnnotations: (n: number) => `${n} remark(s) (zabilježba) on the shares – they do not change the owners.`,
  },

  publish: {
    working: 'Publishing…',
    done: 'Published. Live for everyone in about a minute.',
    commit: (sha: string) => `commit ${sha}`,
    conflict:
      'Newer data was published while you were working, so nothing was published. Wait about a minute for it to go live, then load the published data and run Update again. What this run found stays in this browser until you do.',
    blocked:
      'The published data has changed since the copy in this browser was made, so an update made from this copy could not be published. Load the published data first – edits that are saved only in this browser will be replaced by it.',
    loadPublished: 'Load the published data',
    retry: 'Retry',
    publishNow: 'Publish',
    unauthorized: 'The token was not accepted for publishing. Enter it again.',
    unavailable: 'Publishing is not set up on this site, so nothing was published.',
    unpublished: (plots: number, list: string, shapes: number) =>
      `This browser has edits that are not in the published data: ${[plots ? `${plots} plot record(s) (${list})` : '', shapes ? `${shapes} shape or review edit(s)` : ''].filter(Boolean).join(' and ')}. Publishing will include them.`,
    failNetwork: 'No connection to the publishing service.',
    failTimeout: 'The publishing service did not answer in time.',
    failServer: (status: number) => `The publishing service answered with an error (HTTP ${status}).`,
    failGithub: (step: string, status: number | null) => `GitHub refused or did not answer (${step}${status ? `: HTTP ${status}` : ''}).`,
    failTooLarge: 'The data is too large to publish (over 2 MB).',
    failRefused: (detail: string) => `The publishing service refused the data: ${detail}.`,
  },

  excel: {
    plotsSheet: 'Plots',
    zonesSheet: 'Zones',
    reviewSheet: 'Review',
    plotCols: ['Plot number', 'Zones', 'Area (m²)', 'Area in UPU (m²)', 'Status', 'Owners', 'Shares', 'Our share', 'Contact', 'Notes', 'Last updated', 'Edited shape'],
    zoneCols: [
      'Zone', 'Land use', 'Zone area (m²)', 'Plot area counted (m²)', 'Our area (m²)', '% owned by area',
      'Plots', '% owned by count', 'Owned', 'Negotiating', 'Not owned', 'No data', 'Needs review – excluded (m²)',
    ],
    reviewCols: ['Shape', 'Candidates', 'Area (m²)', 'Zones', 'Reason', 'Resolution'],
    resolvedPlot: (n: string) => `plot ${n}`,
    resolvedRoad: 'not a plot (road)',
    unresolved: 'unresolved',
  },
};

export type Strings = typeof base;

type Wording<T> = T extends (...args: never[]) => unknown ? T : T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: Wording<T[K]> } : T;

/**
 * What a project calls differently from the wording above, by project slug.
 * Trogir has no urban plan: its one "zone" is the outline of the subject plots (predmetne čestice) of the
 * workbook, every other plot is a neighbouring plot (susjedna čestica), and the city is Trogir.
 */
const PROJECT_WORDING: Record<string, Wording<Strings>> = {
  trogir: {
    layers: { zones: 'Outline of the subject plots' },
    status: { city: 'State / City of Trogir' },
    plot: { zone: 'Group', noZone: 'Neighbouring plot', outsideUpu: 'Neighbouring plot', inUpu: 'in the subject plots' },
    zone: { title: '', area: 'Area', allPlots: 'All subject plots', noPlots: 'No plots.' },
    summary: { title: 'Summary', zones: 'Subject plots', whole: 'Subject plots' },
    excel: {
      zonesSheet: 'Groups',
      plotCols: ['Plot number', 'Group', 'Area (m²)', 'Area in subject plots (m²)', 'Status', 'Owners', 'Shares', 'Our share', 'Contact', 'Notes', 'Last updated', 'Edited shape'],
      zoneCols: [
        'Group', 'Land use', 'Area (m²)', 'Plot area counted (m²)', 'Our area (m²)', '% owned by area',
        'Plots', '% owned by count', 'Owned', 'Negotiating', 'Not owned', 'No data', 'Needs review – excluded (m²)',
      ],
    },
  },
};

/** The wording with a project's own words put in; anything the project does not name stays as it is. */
export function withWording<T>(words: T, own: Wording<T> | undefined): T {
  if (!own) return words;
  const out = { ...words } as Record<string, unknown>;
  for (const [k, v] of Object.entries(own as Record<string, unknown>)) {
    const cur = out[k];
    const nested = typeof v === 'object' && v !== null && !Array.isArray(v) && typeof cur === 'object' && cur !== null && !Array.isArray(cur);
    out[k] = nested ? withWording<object>(cur as object, v as Wording<object>) : v;
  }
  return out as T;
}

/** The wording of a project (for tests and tools); the app uses `strings`. */
export const stringsFor = (slug: string): Strings => withWording<Strings>(base, PROJECT_WORDING[slug]);

export const strings: Strings = stringsFor(project.slug);
