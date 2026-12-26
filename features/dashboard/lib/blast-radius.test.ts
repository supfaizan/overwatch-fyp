import { describe, expect, it } from 'vitest';
import { blastRadiusPath, type Pin, stillPinned } from './blast-radius';

describe('blastRadiusPath', () => {
  it('asks about a file itself, and a symbol by the file it is defined in', () => {
    expect(blastRadiusPath({ label: 'File', path: 'api/users.py' })).toBe('api/users.py');
    expect(blastRadiusPath({ label: 'Symbol', path: 'api/users.py' })).toBe('api/users.py');
  });

  it('has nothing to ask about folders, packages, routes or no selection', () => {
    expect(blastRadiusPath({ label: 'Module', path: 'api' })).toBeNull();
    expect(blastRadiusPath({ label: 'Package', path: null })).toBeNull();
    expect(blastRadiusPath({ label: 'Route', path: 'api/users.py' })).toBeNull();
    expect(blastRadiusPath(undefined)).toBeNull();
  });

  it('has nothing to ask about a file the graph gave no path', () => {
    expect(blastRadiusPath({ label: 'File', path: null })).toBeNull();
  });
});

describe('stillPinned', () => {
  // a row for api/auth.py was clicked while api/users.py was selected, after 3 clicks
  const pin: Pin = {
    subject: 'api/users.py',
    from: 'o/r:api/users.py',
    ids: ['o/r:api/auth.py', 'o/r:api'],
    picks: 3,
  };

  it('stays on the asked file while the focus heads to the row, or lands on it or its folder', () => {
    expect(stillPinned(pin, 'o/r:api/users.py', 3)).toBe(true);
    expect(stillPinned(pin, 'o/r:api/auth.py', 3)).toBe(true);
    expect(stillPinned(pin, 'o/r:api', 3)).toBe(true);
  });

  it('lets go when the selection moves anywhere else', () => {
    expect(stillPinned(pin, 'o/r:api/models.py', 3)).toBe(false);
    expect(stillPinned(pin, null, 3)).toBe(false);
  });

  it('lets go on a click on the diagram, even on the node the row went to', () => {
    expect(stillPinned(pin, 'o/r:api/auth.py', 4)).toBe(false);
    expect(stillPinned(pin, 'o/r:api/users.py', 4)).toBe(false);
  });
});
