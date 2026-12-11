import { PROJECTS, projectFromPath } from './lib/projects';

/**
 * Everything that differs between the projects of the site. The page shows one project at a time and every
 * project is a page load of its own (see Root.tsx), so the open project is fixed when the page starts.
 * The wording that differs is in i18n/strings.ts.
 */
export interface ProjectSettings {
  /** the address of the project (/precko, /trogir); one of PROJECTS in lib/projects.ts */
  slug: string;
  /** shown at the top of the menu and in the browser tab */
  title: string;
  /** false: the project has a button on the start screen but no map yet */
  hasMap: boolean;
  /** folder of the map data on the site, with the slash at the end ("data/", "data/trogir/") */
  dataDir: string;
  /** dev server only: where the ownership file is read and written */
  ownershipApi: string;
  /** the ownership file in the repository, for messages ("Saved to …") */
  ownershipFile: string;
  /** localStorage keys of the browser copy of the ownership data and of the version it was made from */
  storageKey: string;
  storageBaseKey: string;
  /** start of the names of exported files */
  fileBase: string;

  /**
   * Owners that count as "us". Compared ignoring upper/lower case and extra spaces, and matched at the
   * start of the name, so "Opatovina projekt d.o.o." = "OPATOVINA PROJEKT D.O.O." and
   * "LANDMARK GROUP d.o.o. (predbilježba)" counts as Landmark Group.
   */
  ourOwners: string[];
  /**
   * OIBs of our companies. "Refresh ownership" counts a land-registry owner as ours when its OIB is here
   * OR its name matches `ourOwners`; a name that matches with an OIB that is not here is reported, so it can be added.
   */
  ourOwnerOibs: string[];
  /**
   * Plots whose record was set by hand and differs from the sources on purpose. "Refresh ownership" shows
   * what the land registry says, but leaves them unticked.
   */
  protectedPlots: string[];
  /**
   * Owners that are the city: the name contains one of these (case and spaces ignored), e.g. "GRAD ZAGREB"
   * or "JAVNO DOBRO U OPĆOJ UPORABI U NEOTUĐIVOM VLASNIŠTVU GRAD ZAGREB, OIB: …".
   * A plot that is not ours and has no other owner is shown as city-owned.
   */
  cityOwners: string[];
  /** Owners that are the State, matched like cityOwners; such plots are shown with the city's (State / City). */
  stateOwners: string[];

  /**
   * true: the project has an urban plan (UPU) - zones with a land use, roads and the plan boundary.
   * false: there is no plan. The only "zone" is then the outline of the subject plots, the map shows plot
   * status only, and the first view takes in every plot (not just the zone).
   */
  hasPlan: boolean;

  /**
   * true: a plot with no data is filled grey. false: it has no colour, only its border - used where the map
   * also shows plots around the project's own (which have no ownership data and should not stand out).
   * A plot gets its colour as soon as a status is set on it.
   */
  fillNoData: boolean;
}

const precko: ProjectSettings = {
  slug: 'precko',
  title: 'UPU Prečko-zapad',
  hasMap: true,
  dataDir: 'data/',
  ownershipApi: '/api/ownership',
  ownershipFile: 'data/ownership.json',
  storageKey: 'upu-precko-zapad.ownership.v1',
  storageBaseKey: 'upu-precko-zapad.ownership.base',
  fileBase: 'upu-precko-zapad',
  ourOwners: [
    'OPATOVINA PROJEKT',
    'PROJEKT MAKSIMUS',
    'FLAMMULA NEKRETNINE',
    'MONERIS NEKRETNINE',
    'MATARA NEKRETNINE',
    'AEQUUS NEKRETNINE',
    'CURIS NEKRETNINE',
    'SIGILLUM NEKRETNINE',
    'LANDMARK GROUP',
  ],
  ourOwnerOibs: [
    '75108231896', // Opatovina projekt d.o.o.
    '86374543635', // Projekt Maksimus d.o.o.
    '46094261044', // Landmark Group d.o.o.
  ],
  protectedPlots: ['6390', '3676/2', '6366/1', '6367/1', '6394/3'],
  cityOwners: ['GRAD ZAGREB'],
  stateOwners: ['REPUBLIKA HRVATSKA'],
  hasPlan: true,
  fillNoData: true,
};

const trogir: ProjectSettings = {
  slug: 'trogir',
  title: 'Trogir',
  hasMap: true,
  dataDir: 'data/trogir/',
  ownershipApi: '/api/ownership?project=trogir',
  ownershipFile: 'data/ownership.trogir.json',
  storageKey: 'trogir.ownership.v1',
  storageBaseKey: 'trogir.ownership.base',
  fileBase: 'trogir',
  // Nobody is "us" in Trogir yet. When a company is added here, add it to OUR_OWNERS in
  // trogir-map-data/tools/import_ownership.py as well, or set the plots to Owned in the app.
  ourOwners: [],
  ourOwnerOibs: [],
  protectedPlots: [],
  cityOwners: ['GRAD TROGIR'],
  stateOwners: ['REPUBLIKA HRVATSKA'],
  hasPlan: false,
  fillNoData: false,
};

export const PROJECT_SETTINGS: Record<string, ProjectSettings> = { precko, trogir };

/** Settings of the project at this address; null on the start screen and at an address that is no project. */
export function settingsForPath(pathname: string, base?: string): ProjectSettings | null {
  const p = projectFromPath(pathname, base);
  return p ? PROJECT_SETTINGS[p.slug] ?? null : null;
}

/**
 * The project this page shows. Outside a browser (unit tests, server functions) and on the start screen
 * it is Prečko, the first project the app was written for.
 */
export const project: ProjectSettings = (typeof window !== 'undefined' && settingsForPath(window.location.pathname)) || precko;

/** Projects that have a button but no settings here would open an empty page: checked by a unit test. */
export const projectsWithoutSettings = () => PROJECTS.filter((p) => !PROJECT_SETTINGS[p.slug]).map((p) => p.slug);
