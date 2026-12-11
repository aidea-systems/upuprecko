import { describe, expect, it } from 'vitest';
import { PROJECTS } from './lib/projects';
import { PROJECT_SETTINGS, project, projectsWithoutSettings, settingsForPath } from './project';
import { strings, stringsFor } from './i18n/strings';

/** every path to a text in the strings, e.g. "plot.zone" */
const paths = (o: object, at = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? paths(v, `${at}${k}.`) : [`${at}${k}`]));

describe('project settings', () => {
  it('exist for every project on the start screen, under its own address', () => {
    expect(projectsWithoutSettings()).toEqual([]);
    for (const p of PROJECTS) expect(PROJECT_SETTINGS[p.slug].slug).toBe(p.slug);
    expect(Object.keys(PROJECT_SETTINGS).sort()).toEqual(PROJECTS.map((p) => p.slug).sort());
  });

  it('are found from the address of the page', () => {
    expect(settingsForPath('/trogir', '/')?.title).toBe('Trogir');
    expect(settingsForPath('/Precko/', '/')?.title).toBe('UPU Prečko-zapad');
    expect(settingsForPath('/', '/')).toBeNull();
    expect(settingsForPath('/zagreb', '/')).toBeNull();
  });

  it('keep the data of the projects apart: no file, address or browser key is shared', () => {
    const all = Object.values(PROJECT_SETTINGS);
    for (const key of ['dataDir', 'ownershipApi', 'ownershipFile', 'storageKey', 'storageBaseKey', 'fileBase'] as const)
      expect(new Set(all.map((s) => s[key])).size, key).toBe(all.length);
    const keys = all.flatMap((s) => [s.storageKey, s.storageBaseKey]);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of all) expect(s.dataDir.endsWith('/'), s.slug).toBe(true);
  });

  it('leave Prečko where it has always been', () => {
    const p = PROJECT_SETTINGS.precko;
    expect([p.dataDir, p.ownershipApi, p.ownershipFile, p.storageKey, p.storageBaseKey, p.fileBase]).toEqual([
      'data/',
      '/api/ownership',
      'data/ownership.json',
      'upu-precko-zapad.ownership.v1',
      'upu-precko-zapad.ownership.base',
      'upu-precko-zapad',
    ]);
    expect(p.hasPlan).toBe(true);
    expect(p.fillNoData).toBe(true); // plots without data stay grey in Prečko
    expect(p.ourOwners).toContain('OPATOVINA PROJEKT');
    expect(p.cityOwners).toEqual(['GRAD ZAGREB']);
  });

  it('is Prečko outside a browser', () => {
    expect(project).toBe(PROJECT_SETTINGS.precko);
    expect(strings).toEqual(stringsFor('precko'));
  });
});

describe('the wording of a project', () => {
  it('has the same texts in every project - only the words differ', () => {
    const base = paths(stringsFor('precko'));
    for (const p of PROJECTS) expect(paths(stringsFor(p.slug)), p.slug).toEqual(base);
  });

  it('speaks of subject plots and the City of Trogir in Trogir, of zones and the City of Zagreb in Prečko', () => {
    const trogir = stringsFor('trogir');
    const precko = stringsFor('precko');
    expect(trogir.status.city).toBe('State / City of Trogir');
    expect(precko.status.city).toBe('State / City of Zagreb');
    expect(trogir.status.state).toBe('State owned');
    expect(trogir.summary.whole).toBe('Subject plots');
    expect(trogir.plot.noZone).toBe('Neighbouring plot');
    // the texts a project without a plan shows (the plan's own layers and legend are hidden there)
    const shown = [
      ...Object.values(trogir.status),
      ...Object.values(trogir.plot),
      ...Object.values(trogir.summary),
      ...trogir.excel.plotCols,
      ...trogir.excel.zoneCols,
      trogir.excel.zonesSheet,
      trogir.layers.zones,
      trogir.zone.title,
      trogir.zone.area,
      trogir.zone.allPlots,
      trogir.zone.noPlots,
    ];
    for (const text of shown) if (typeof text === 'string') expect(text).not.toMatch(/Zagreb|UPU|zone/i);
    // what is not about the plan is worded the same
    expect(trogir.status.owned).toBe(precko.status.owned);
    expect(trogir.refresh).toEqual(precko.refresh);
  });

  it('is unchanged for a project without wording of its own', () => {
    expect(stringsFor('precko')).toEqual(stringsFor('no-such-project'));
  });
});
