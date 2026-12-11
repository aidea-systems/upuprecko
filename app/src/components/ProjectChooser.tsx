import { strings as t } from '../i18n/strings';
import { PROJECTS, homeUrl, projectUrl, type Project } from '../lib/projects';

/** The start screen: black, with one button per project. */
export function ProjectChooser() {
  return (
    <main className="start">
      <nav className="start-buttons" aria-label={t.projects.choose}>
        {PROJECTS.map((p) => (
          <a key={p.slug} className="start-button" href={projectUrl(p)}>
            {p.name}
          </a>
        ))}
      </nav>
    </main>
  );
}

/** A project that has a button but no map yet. */
export function ProjectPending({ project }: { project: Project }) {
  return (
    <main className="start">
      <div className="start-pending">
        <h1>{project.name}</h1>
        <p>{t.projects.pending}</p>
        <a className="start-back" href={homeUrl()}>
          ← {t.projects.all}
        </a>
      </div>
    </main>
  );
}
