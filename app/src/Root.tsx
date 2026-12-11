import { lazy, Suspense, useEffect } from 'react';
import { strings as t } from './i18n/strings';
import { homeUrl, projectFromPath } from './lib/projects';
import { PROJECT_SETTINGS } from './project';
import { ProjectChooser, ProjectPending } from './components/ProjectChooser';

// The map (with MapLibre) is downloaded only when a project is opened, so the start screen appears at once.
const MapApp = lazy(() => import('./App'));

/**
 * What the address shows: the start screen with the project buttons at "/", a project at "/<slug>".
 * The buttons are ordinary links, so every screen is a page load of its own and the browser's Back works.
 * That is also why the map can take its settings and wording from the open project when the page starts
 * (project.ts): one page load never shows two projects.
 */
export default function Root() {
  const project = projectFromPath(window.location.pathname);
  const settings = project ? PROJECT_SETTINGS[project.slug] : undefined;
  const isHome = window.location.pathname === homeUrl();

  useEffect(() => {
    document.title = project ? `${settings?.title ?? project.name} · ${t.app.subtitle}` : t.app.subtitle;
    // an address that is not a project shows the start screen: say so in the address bar as well
    if (!project && !isHome) window.history.replaceState(null, '', homeUrl());
  }, [project, settings, isHome]);

  if (!project) return <ProjectChooser />;
  if (!settings?.hasMap) return <ProjectPending project={project} />;
  return (
    <Suspense fallback={<div className="splash">{t.app.loading}</div>}>
      <MapApp />
    </Suspense>
  );
}
