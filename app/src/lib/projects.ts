/** One project of the site: a button on the start screen and an address of its own (/<slug>). */
export interface Project {
  /** the address: /precko, /trogir */
  slug: string;
  /** the text on the button */
  name: string;
}

/** The projects, in the order of their buttons on the start screen. */
export const PROJECTS: readonly Project[] = [
  { slug: 'trogir', name: 'Trogir' },
  { slug: 'precko', name: 'Prečko' },
];

/** Address of the start screen (the one with the project buttons). */
export const homeUrl = (base: string = import.meta.env.BASE_URL) => base;

/** Address of a project. */
export const projectUrl = (p: Project, base: string = import.meta.env.BASE_URL) => `${base}${p.slug}`;

/**
 * Which project an address opens; null for the start screen and for an address that is not a project.
 * Upper/lower case, a slash at the end and Croatian letters do not matter: /precko, /Precko/ and /prečko are the same.
 */
export function projectFromPath(pathname: string, base: string = import.meta.env.BASE_URL): Project | null {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    /* not valid percent-encoding: compare it as it is */
  }
  if (path.startsWith(base)) path = path.slice(base.length);
  const slug = path
    .replace(/^\/+|\/+$/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  return PROJECTS.find((p) => p.slug === slug) ?? null;
}
