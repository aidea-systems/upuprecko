import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlotsFC } from '../types';

const dir = join(__dirname, '..', '..', '..', 'upu-precko-zapad-map-data');
const plots: PlotsFC = JSON.parse(readFileSync(join(dir, 'plots.geojson'), 'utf8'));
const official: { features: { properties: { ref: string; gml_id: string } }[] } = JSON.parse(
  readFileSync(join(dir, 'official', 'cadastre_parcels_EPSG3765.geojson'), 'utf8'),
);

describe('OSS parcel id of every plot', () => {
  it('is a distinct whole number on every plot', () => {
    const ids = plots.features.map((f) => f.properties.oss_parcel_id);
    for (const [i, id] of ids.entries()) expect(Number.isInteger(id) && id! > 0, plots.features[i].properties.id).toBe(true);
    expect(new Set(ids).size).toBe(plots.features.length);
  });

  it('is the number in the DGU feature id of the same official parcel', () => {
    const gml = new Map(official.features.map((f) => [f.properties.ref, f.properties.gml_id]));
    for (const f of plots.features) expect(`CP.${f.properties.oss_parcel_id}`, f.properties.id).toBe(gml.get(f.properties.cadastral_ref!));
  });

  it('gives 41106113 for plot 6356/1 in Donje Vrapče (339318) - the id checked by hand against OSS', () => {
    const p = plots.features.find((f) => f.properties.cadastral_ref === '339318-6356/1')!.properties;
    expect(p.oss_parcel_id).toBe(41106113);
  });
});

describe('the Trogir plots', () => {
  const tdir = join(__dirname, '..', '..', '..', 'trogir-map-data');
  const tplots: PlotsFC = JSON.parse(readFileSync(join(tdir, 'plots.geojson'), 'utf8'));
  type Official = { ref: string; label: string; oss_parcel_id: number; in_workbook: boolean; group?: string; registered_area_m2?: number; borders_workbook_plots?: { plot: string; shared_border_m: number }[] };
  const tofficial: { features: { properties: Official }[] } = JSON.parse(readFileSync(join(tdir, 'official', 'cadastre_parcels_EPSG3765.geojson'), 'utf8'));
  /** the plots of the workbook, and the parcels put on the map around them */
  const listed = tplots.features.filter((f) => !f.properties.context);
  const around = tplots.features.filter((f) => f.properties.context);
  const zones: { features: { properties: { zone: string } }[] } = JSON.parse(readFileSync(join(tdir, 'zones.geojson'), 'utf8'));
  const group = (f: PlotsFC['features'][number]) => (f.properties as unknown as { group: string }).group;

  it('are the 19 plots of the workbook, each with the OSS parcel id of the same official parcel', () => {
    expect(listed).toHaveLength(19);
    const inWorkbook = tofficial.features.filter((f) => f.properties.in_workbook);
    expect(inWorkbook).toHaveLength(19);
    const official = new Map(inWorkbook.map((f) => [f.properties.ref, f.properties]));
    for (const f of listed) {
      const p = f.properties;
      const o = official.get(p.cadastral_ref!);
      expect(o, p.id).toBeDefined();
      expect(p.oss_parcel_id, p.id).toBe(o!.oss_parcel_id);
      expect(p.id).toBe(o!.label);
      expect(p.plot_number).toBe(o!.label);
      expect(p.cadastral_ref).toBe(`330779-${o!.label}`); // k.o. Trogir
      expect(group(f), p.id).toBe(o!.group);
    }
    expect(new Set(tplots.features.map((f) => f.properties.oss_parcel_id)).size).toBe(tplots.features.length);
    expect(new Set(tplots.features.map((f) => f.properties.id)).size).toBe(tplots.features.length);
  });

  it('have around them every official parcel that shares a border with one of them - and no other', () => {
    const bordering = tofficial.features.map((f) => f.properties).filter((p) => !p.in_workbook && (p.borders_workbook_plots?.length ?? 0) > 0);
    expect(around.map((f) => f.properties.cadastral_ref).sort()).toEqual(bordering.map((p) => p.ref).sort());
    const official = new Map(bordering.map((p) => [p.ref, p]));
    const workbook = new Set(listed.map((f) => f.properties.id));
    for (const f of around) {
      const p = f.properties;
      const o = official.get(p.cadastral_ref!)!;
      expect(p.oss_parcel_id, p.id).toBe(o.oss_parcel_id);
      expect(p.id).toBe(o.label);
      expect(p.registered_area_m2, p.id).toBe(o.registered_area_m2);
      expect(group(f), p.id).toBe('around');
      // on the map for context only: in no group, and it borders a plot of the workbook for more than a corner
      expect(p.zones, p.id).toEqual([]);
      expect(p.area_in_upu_m2, p.id).toBe(0);
      expect(o.borders_workbook_plots!.length, p.id).toBeGreaterThan(0);
      for (const b of o.borders_workbook_plots!) {
        expect(workbook.has(b.plot), `${p.id} borders ${b.plot}`).toBe(true);
        expect(b.shared_border_m, `${p.id} borders ${b.plot}`).toBeGreaterThanOrEqual(0.05);
      }
    }
    // 1545 is the one parcel bordering a subject plot (1544) that the workbook does not list
    const subject = new Set(listed.filter((f) => group(f) === 'subject').map((f) => f.properties.id));
    const besideSubject = bordering.filter((p) => p.borders_workbook_plots!.some((b) => subject.has(b.plot))).map((p) => p.label);
    expect(besideSubject).toEqual(['1545']);
  });

  it('gives 17066011 for plot 1557 - the id checked by hand against OSS', () => {
    expect(tplots.features.find((f) => f.properties.id === '1557')!.properties.oss_parcel_id).toBe(17066011);
  });

  it('have the five subject plots in the one zone, whole, and the neighbours in none', () => {
    expect(zones.features.map((z) => z.properties.zone)).toEqual(['Subject plots']);
    const subject = listed.filter((f) => group(f) === 'subject');
    expect(subject.map((f) => f.properties.id).sort()).toEqual(['1543', '1544', '1554', '1556/1', '1557']);
    for (const f of subject) {
      expect(f.properties.zones.map((z) => z.zone), f.properties.id).toEqual(['Subject plots']);
      expect(f.properties.area_in_upu_m2, f.properties.id).toBeCloseTo(f.properties.area_m2, 1);
    }
    for (const f of listed.filter((x) => group(x) !== 'subject')) {
      expect(group(f)).toBe('neighbour');
      expect(f.properties.zones, f.properties.id).toEqual([]);
      expect(f.properties.area_in_upu_m2, f.properties.id).toBe(0);
    }
  });
});
