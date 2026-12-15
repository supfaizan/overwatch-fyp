import { describe, expect, it } from 'vitest';
import { readBack, readNext, type Trail } from './reading';

const symbol: Trail = {
  shown: { path: 'api/users.py', lines: { start: 10, end: 20 } },
  before: [],
};

describe('readNext', () => {
  it('reads the next file whole and keeps the shown one to go back to', () => {
    expect(readNext(symbol, 'api/auth.py')).toEqual({
      shown: { path: 'api/auth.py' },
      before: [symbol.shown],
    });
  });
});

describe('readBack', () => {
  it('steps back one file at a time, the first at the lines it was opened at', () => {
    const twice = readNext(readNext(symbol, 'api/auth.py'), 'api/models.py');
    const once = readBack(twice);
    expect(once).toEqual({ shown: { path: 'api/auth.py' }, before: [symbol.shown] });
    expect(readBack(once)).toEqual(symbol);
  });

  it('has nothing to go back to from the first file', () => {
    expect(readBack(symbol)).toBe(symbol);
  });

  it('goes back to a file read twice each time it was left', () => {
    const there = readNext(readNext(symbol, 'api/auth.py'), 'api/users.py');
    expect(readBack(there).shown).toEqual({ path: 'api/auth.py' });
    expect(readBack(readBack(there)).shown).toEqual(symbol.shown);
  });
});
