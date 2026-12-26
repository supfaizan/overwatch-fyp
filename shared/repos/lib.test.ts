import { describe, expect, it } from 'vitest';
import {
  elapsedText,
  groupByOwner,
  isLagging,
  LAGGING_AFTER_MS,
  pickRepo,
  progressText,
  slowText,
  viewableRepos,
} from './lib';
import type { AvailableRepo, ConnectedRepo, IndexProgress } from './types';

const repo = (name: string, overrides: Partial<ConnectedRepo> = {}): ConnectedRepo => {
  return {
    repo_full_name: name,
    default_branch: 'main',
    access_status: 'active',
    parse_status: 'done',
    parse_error: null,
    indexed_at: '2026-10-01T00:00:00Z',
    graph_stats: null,
    ...overrides,
  };
};

describe('viewableRepos', () => {
  it('keeps a repo being re-indexed, since its last graph is still there', () => {
    expect(viewableRepos([repo('acme/api', { parse_status: 'in_progress' })])).toHaveLength(1);
  });

  it('drops repos never indexed or no longer reachable', () => {
    const repos = [
      repo('acme/new', { indexed_at: null, parse_status: 'pending' }),
      repo('acme/gone', { access_status: 'revoked' }),
    ];
    expect(viewableRepos(repos)).toEqual([]);
  });
});

describe('pickRepo', () => {
  const fresh = repo('acme/new', { indexed_at: null, parse_status: 'pending' });
  const repos = [
    repo('acme/api'),
    repo('acme/web'),
    fresh,
    repo('acme/gone', { access_status: 'revoked' }),
  ];
  const pick = (requested: string | null, lastUsed: string | null = null) => {
    return pickRepo(repos, requested, lastUsed)?.repo_full_name;
  };

  it('opens the requested repo, even while its first index runs', () => {
    expect(pick('acme/web')).toBe('acme/web');
    expect(pick('acme/new')).toBe('acme/new');
  });

  it('never opens a repo whose access was lost', () => {
    expect(pick('acme/gone')).toBe('acme/api');
  });

  it('falls back to the last-used repo, and the URL wins over it', () => {
    expect(pick(null, 'acme/web')).toBe('acme/web');
    expect(pick('acme/api', 'acme/web')).toBe('acme/api');
  });

  it('ignores a last-used repo that was disconnected or lost access', () => {
    expect(pick(null, 'acme/deleted')).toBe('acme/api');
    expect(pick(null, 'acme/gone')).toBe('acme/api');
  });

  it('opens a repo still on its first index when none has a graph yet', () => {
    expect(pickRepo([fresh], null, null)?.repo_full_name).toBe('acme/new');
    expect(pickRepo([fresh, repo('acme/api')], null, null)?.repo_full_name).toBe('acme/api');
  });

  it('is null when no repo can be reached', () => {
    expect(pickRepo([], null, null)).toBeNull();
    expect(pickRepo([repo('acme/gone', { access_status: 'revoked' })], null, null)).toBeNull();
  });
});

describe('groupByOwner', () => {
  const available = (full_name: string): AvailableRepo => {
    return {
      id: full_name.length,
      full_name,
      private: false,
      default_branch: 'main',
      installation_id: 1,
      connected: false,
    };
  };

  it('groups by owner, alphabetical regardless of case', () => {
    const groups = groupByOwner(
      ['zeta/web', 'beta/api', 'zeta/Api-gateway', 'Acme/site'].map(available),
    );
    expect(groups.map((group) => {
      return [
        group.owner,
        group.repos.map((r) => {
          return r.full_name;
        }),
      ];
    })).toEqual([
      ['Acme', ['Acme/site']],
      ['beta', ['beta/api']],
      ['zeta', ['zeta/Api-gateway', 'zeta/web']],
    ]);
  });
});

describe('progressText', () => {
  const progress = (overrides: Partial<IndexProgress> = {}): IndexProgress => {
    return {
      stage: 'saving',
      done: 2400,
      total: 3256,
      slow: null,
      elapsed_seconds: 0,
      cancel_requested: false,
      ...overrides,
    };
  };

  it('counts what is done of a step that has a count', () => {
    expect(progressText(progress())).toBe('Saving the diagram · 2,400 of 3,256');
  });

  it('names a step without a count on its own', () => {
    expect(progressText(progress({ stage: 'downloading', total: null }))).toBe(
      'Downloading the code',
    );
  });

  it('says how many files are being read, not a count that jumps from none to all', () => {
    expect(progressText(progress({ stage: 'reading', done: 0, total: 496 }))).toBe(
      'Reading 496 files',
    );
  });

  it('never counts past the total', () => {
    expect(progressText(progress({ done: 4000 }))).toBe('Saving the diagram · 3,256 of 3,256');
  });

  it('names the blast-radius steps', () => {
    expect(progressText(progress({ stage: 'history', total: null }))).toBe(
      'Looking at past changes',
    );
    expect(progressText(progress({ stage: 'training', total: null }))).toBe(
      'Learning from past changes',
    );
  });

  it('says it is starting before the first report', () => {
    expect(progressText(null)).toBe('Starting');
    expect(progressText(progress({ stage: null }))).toBe('Starting');
  });

  it('reads a step a newer backend added as plain indexing', () => {
    expect(progressText(progress({ stage: 'linting' as IndexProgress['stage'], total: null })))
      .toBe('Indexing');
  });
});

describe('elapsedText', () => {
  it('rounds down to seconds, minutes, then hours and minutes', () => {
    expect(elapsedText(42.9)).toBe('42 s');
    expect(elapsedText(4 * 60 + 59)).toBe('4 min');
    expect(elapsedText(65 * 60)).toBe('1 h 5 min');
  });
});

describe('slowText', () => {
  it('names the slow service and says it will still finish', () => {
    expect(slowText('graph_database')).toBe(
      'Taking longer than usual: the graph database is responding slowly. It will still finish.',
    );
  });
});

describe('isLagging', () => {
  it('lags once no fresh status has come for a while', () => {
    expect(isLagging(0, LAGGING_AFTER_MS)).toBe(false);
    expect(isLagging(0, LAGGING_AFTER_MS + 1)).toBe(true);
  });
});
