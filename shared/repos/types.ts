// mirrors the backend schemas (app/github)

import type { JobStatus } from '@/shared/lib/job-status';

export const ACCESS_STATUS = {
  active: 'active',
  revoked: 'revoked',
  needsInstall: 'needs_install',
} as const;

export type AccessStatus = (typeof ACCESS_STATUS)[keyof typeof ACCESS_STATUS];

/** The step a running index is on (mirrors the backend's `IndexStage`). */
export const INDEX_STAGE = {
  downloading: 'downloading',
  reading: 'reading',
  saving: 'saving',
  cleaning: 'cleaning',
  embedding: 'embedding',
  // blast radius, when it's on
  history: 'history',
  training: 'training',
} as const;

export type IndexStage = (typeof INDEX_STAGE)[keyof typeof INDEX_STAGE];

/** An outside service a running index is waiting on longer than usual (mirrors `SlowService`). */
export const SLOW_SERVICE = {
  github: 'github',
  graphDatabase: 'graph_database',
  embeddings: 'embeddings',
} as const;

export type SlowService = (typeof SLOW_SERVICE)[keyof typeof SLOW_SERVICE];

/** How far a running index has got; only while one is running. */
export type IndexProgress = {
  /** Null for the moment between starting and the first report. */
  stage: IndexStage | null;
  done: number;
  /** Null when the step has no count, like downloading. */
  total: number | null;
  slow: SlowService | null;
  /** By the server's clock, as of the response. */
  elapsed_seconds: number;
  cancel_requested: boolean;
};

export type ConnectedRepo = {
  repo_full_name: string;
  default_branch: string;
  access_status: AccessStatus;
  parse_status: JobStatus;
  parse_error: string | null;
  indexed_at: string | null;
  graph_stats: { files?: number } | null;
  // optional: a backend from before progress and cancelling sends neither
  progress?: IndexProgress | null;
  /** The last index was cancelled: the graph is the one from before it, or there's none yet. */
  index_cancelled?: boolean;
};

/** A repo the user can see through one of their GitHub App installations. */
export type AvailableRepo = {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string | null;
  installation_id: number;
  connected: boolean;
};

export type Installations = {
  install_url: string;
  installations: {
    id: number;
    account_login: string;
    account_type: string;
    repository_selection: string | null;
  }[];
};
