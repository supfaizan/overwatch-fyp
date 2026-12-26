import { isRunning as isJobRunning } from '@/shared/lib/job-status';
import {
  ACCESS_STATUS,
  type ConnectedRepo,
  INDEX_STAGE,
  type IndexProgress,
  type IndexStage,
  type SlowService,
} from './types';

export const isRunning = (repo: Pick<ConnectedRepo, 'parse_status'>) => {
  return isJobRunning(repo.parse_status);
};

const isReachable = (repo: ConnectedRepo) => {
  return repo.access_status === ACCESS_STATUS.active;
};

/** Repos with a graph to show: indexed at least once (a re-index keeps the old graph) and still reachable. */
export function viewableRepos(repos: ConnectedRepo[]): ConnectedRepo[] {
  return repos.filter((repo) => {
    return repo.indexed_at !== null && isReachable(repo);
  });
}

/**
 * The repo to show: the one asked for (even if its first index is still running), else the last one used,
 * else the first with a graph, else one still waiting for its first. Null when none can be reached.
 */
export function pickRepo(
  repos: ConnectedRepo[],
  requested: string | null,
  lastUsed: string | null,
): ConnectedRepo | null {
  const reachable = (name: string | null) => {
    return repos.find((repo) => {
      return repo.repo_full_name === name && isReachable(repo);
    });
  };
  return reachable(requested) ?? reachable(lastUsed) ?? viewableRepos(repos)[0]
    ?? repos.find(isReachable) ?? null;
}

/** Repos by owner, owners and names alphabetical regardless of case. */
export function groupByOwner<T extends { full_name: string }>(
  repos: T[],
): { owner: string; repos: T[] }[] {
  const byName = (a: string, b: string) => {
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  };
  const groups = new Map<string, T[]>();
  for (const repo of repos) {
    const owner = repo.full_name.split('/')[0];
    groups.set(owner, [...(groups.get(owner) ?? []), repo]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => {
      return byName(a, b);
    })
    .map(([owner, list]) => {
      return {
        owner,
        repos: list.sort((a, b) => {
          return byName(a.full_name, b.full_name);
        }),
      };
    });
}

// keyed by user (browsers get shared) and workspace (each has its own repos)
const lastRepoKey = (userId: string, workspaceId: string) => {
  return `ow_last_repo:${userId}:${workspaceId}`;
};

export function readLastRepo(userId: string, workspaceId: string): string | null {
  try {
    return localStorage.getItem(lastRepoKey(userId, workspaceId));
  } catch {
    return null;
  }
}

export function saveLastRepo(userId: string, workspaceId: string, repoFullName: string): void {
  try {
    localStorage.setItem(lastRepoKey(userId, workspaceId), repoFullName);
  } catch {
    // storage blocked: the dashboard just opens the first repo next time
  }
}

const stageLabels: Record<IndexStage, string> = {
  downloading: 'Downloading the code',
  reading: 'Reading the files',
  saving: 'Saving the diagram',
  cleaning: 'Tidying up',
  embedding: 'Making the code searchable',
  history: 'Looking at past changes',
  training: 'Learning from past changes',
};

const count = (value: number) => {
  return value.toLocaleString('en-US');
};

/** What a running index is doing, e.g. "Saving the diagram · 2,400 of 3,256". */
export function progressText(progress: IndexProgress | null | undefined): string {
  if (!progress?.stage) {
    return 'Starting';
  }
  // a step a newer backend added reads as plain indexing
  const label = stageLabels[progress.stage] ?? 'Indexing';
  if (progress.total === null || progress.total === 0) {
    return label;
  }
  // the files are read all at once, so there's no "x of y" worth showing
  if (progress.stage === INDEX_STAGE.reading) {
    return `Reading ${count(progress.total)} ${progress.total === 1 ? 'file' : 'files'}`;
  }
  return `${label} · ${count(Math.min(progress.done, progress.total))} of ${count(progress.total)}`;
}

/** How long it has run, roughly: "40 s", "4 min", "1 h 5 min". */
export function elapsedText(seconds: number): string {
  if (seconds < 60) {
    return `${Math.max(0, Math.floor(seconds))} s`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const slowNames: Record<SlowService, string> = {
  github: 'GitHub is',
  graph_database: 'the graph database is',
  embeddings: 'the embeddings service is',
};

/** The server-side slow warning: the index itself is waiting on a slow service. */
export function slowText(service: SlowService): string {
  const name = slowNames[service] ?? 'a service is';
  return `Taking longer than usual: ${name} responding slowly. It will still finish.`;
}

/** No fresh status for this long, while it's polled every few seconds, means the user's connection is slow. */
export const LAGGING_AFTER_MS = 10_000;

export function isLagging(updatedAt: number, now: number): boolean {
  return now - updatedAt > LAGGING_AFTER_MS;
}
