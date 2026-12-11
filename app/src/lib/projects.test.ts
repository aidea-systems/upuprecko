import { describe, expect, it } from 'vitest';
import { PROJECTS, homeUrl, projectFromPath, projectUrl } from './projects';

describe('projects', () => {
  it('lists Trogir and Prečko, in that order', () => {
    expect(PROJECTS.map((p) => p.name)).toEqual(['Trogir', 'Prečko']);
  });

  it('gives every project an address of its own that leads back to it', () => {
    for (const p of PROJECTS) {
      expect(projectUrl(p, '/')).toBe(`/${p.slug}`);
      expect(projectFromPath(projectUrl(p, '/'), '/')).toBe(p);
    }
    expect(new Set(PROJECTS.map((p) => p.slug)).size).toBe(PROJECTS.length);
  });

  it('opens the start screen at the root and at an address that is not a project', () => {
    expect(homeUrl('/')).toBe('/');
    expect(projectFromPath('/', '/')).toBeNull();
    expect(projectFromPath('', '/')).toBeNull();
    expect(projectFromPath('/zagreb', '/')).toBeNull();
    expect(projectFromPath('/precko/more', '/')).toBeNull();
  });

  it('does not mind case, a slash at the end or Croatian letters', () => {
    const precko = PROJECTS.find((p) => p.slug === 'precko');
    expect(projectFromPath('/Precko', '/')).toBe(precko);
    expect(projectFromPath('/precko/', '/')).toBe(precko);
    expect(projectFromPath('/prečko', '/')).toBe(precko);
    expect(projectFromPath('/pre%C4%8Dko', '/')).toBe(precko);
    expect(projectFromPath('/%E0%A4%A', '/')).toBeNull(); // broken percent-encoding
  });

  it('works when the site is served from a sub-folder', () => {
    expect(projectFromPath('/maps/trogir', '/maps/')?.slug).toBe('trogir');
    expect(projectFromPath('/maps/', '/maps/')).toBeNull();
    expect(projectUrl(PROJECTS[0], '/maps/')).toBe('/maps/trogir');
  });
});
