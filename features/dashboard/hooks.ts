'use client';

import { ApiError } from '@/shared/api/envelope';
import { isRunning, JOB_POLL_MS, JOB_STATUS } from '@/shared/lib/job-status';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import * as dashboardApi from './api';
import { ancestorsOf } from './lib/ancestors';
import { BLAST_RADIUS_ERROR } from './lib/blast-radius';
import { isDrawable } from './lib/canvas';
import { useViewStore } from './store';
import type { ViewOptions } from './types';

const keys = {
  viewOptions: ['graph', 'view-options'] as const,
  view: (repo: string, expand: string[], reveal: string[]) => {
    return ['graph', 'view', repo, { expand, reveal }] as const;
  },
  blastRadius: (repo: string, path: string) => {
    return ['graph', 'blast-radius', repo, path] as const;
  },
};

const SETTLED_ERRORS = new Set<string>(Object.values(BLAST_RADIUS_ERROR));
/** About two minutes of asking again while the repo's history is still being read. */
const MAX_HISTORY_POLLS = 40;

/** The backend's cap on open folders (MAX_EXPANDED), until the view options say otherwise. */
const MAX_OPEN_FALLBACK = 64;

/** The filter vocabulary and page size; only changes with the backend. */
export function useViewOptions() {
  return useQuery({
    queryKey: keys.viewOptions,
    queryFn: dashboardApi.getViewOptions,
    staleTime: Infinity,
  });
}

export function useGraphView(repo: string) {
  const expanded = useViewStore((state) => {
    return state.expanded;
  });
  const revealed = useViewStore((state) => {
    return state.revealed;
  });
  const adopt = useViewStore((state) => {
    return state.adopt;
  });

  const result = useQuery({
    queryKey: keys.view(repo, expanded, revealed),
    queryFn: () => {
      return dashboardApi.getGraphView(repo, { expand: expanded, reveal: revealed });
    },
    // opening a folder is a new query; keep the old view on screen meanwhile, but never another repo's
    placeholderData: (previous) => {
      return (previous?.repo_full_name === repo ? previous : undefined);
    },
    // a repo being re-indexed is worth polling until its new graph lands
    refetchInterval: ({ state }) => {
      return isRunning(state.data?.parse_status) ? JOB_POLL_MS : false;
    },
    // a failed index may have been retried from Settings since, and nothing polls until that's known
    refetchOnMount: ({ state }) => {
      return state.data?.parse_status === JOB_STATUS.failed ? 'always' : true;
    },
  });

  // the server decides what is actually open; adopt ignores an unchanged set, so this settles at once.
  // not while a first index is saving: what's open in part of a graph isn't what will be in all of it
  const open = result.data && isDrawable(result.data) ? result.data.expanded : undefined;
  useEffect(() => {
    if (open) {
      adopt(open.map((container) => {
        return container.id;
      }));
    }
  }, [open, adopt]);

  return result;
}

/**
 * Walkthroughs of the flows chat answers describe. `play` shows an answer's steps from the first,
 * playing, or paused at `cursor`; nothing for an answer without steps.
 */
export function useWalkthrough(repo: string) {
  const { data: options } = useViewOptions();

  const play = useCallback((answerId: string, nodeIds: string[], cursor?: number) => {
    useViewStore.getState().startWalk(
      nodeIds.map((nodeId) => {
        return { nodeId, ancestors: ancestorsOf(nodeId, repo) };
      }),
      options?.max_expanded ?? MAX_OPEN_FALLBACK,
      answerId,
      cursor,
    );
  }, [repo, options]);

  return { play };
}

/**
 * The files most likely to need changing with `path`, and why; off while there's no path, and unless
 * the backend says it has blast radius switched on. Asks again for a while if the backend is still
 * reading the repo's history.
 */
export function useBlastRadius(repo: string, path: string | null) {
  const { data: options } = useViewOptions();
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: keys.blastRadius(repo, path ?? ''),
    queryFn: async () => {
      try {
        return await dashboardApi.getBlastRadius(repo, path ?? '');
      } catch (error) {
        // switched off since the options were read: they learn it, so the diagram acts as with it off
        if (error instanceof ApiError && error.errorCode === BLAST_RADIUS_ERROR.unavailable) {
          queryClient.setQueryData<ViewOptions>(keys.viewOptions, (current) => {
            return current && { ...current, blast_radius_enabled: false };
          });
        }
        throw error;
      }
    },
    // never asked of a backend that hasn't said it's on: no request per click that's sure to be refused
    enabled: path !== null && options?.blast_radius_enabled === true,
    // another file's answer stays as placeholder, so a panel already showing stays up while it loads
    placeholderData: keepPreviousData,
    // switched off, or a file not indexed, answers the same on a retry; anything else retries once
    retry: (failureCount, error) => {
      return !(error instanceof ApiError && SETTLED_ERRORS.has(error.errorCode))
        && failureCount < 1;
    },
    // bounded: a first count that never finishes (it failed) mustn't keep an open panel polling
    refetchInterval: ({ state }) => {
      return state.data?.history_commits === 0 && state.dataUpdateCount < MAX_HISTORY_POLLS
        ? JOB_POLL_MS
        : false;
    },
  });
}
