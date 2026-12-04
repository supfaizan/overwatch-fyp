import { describe, expect, it } from 'vitest';
import { blastRadiusPath } from './blast-radius';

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
