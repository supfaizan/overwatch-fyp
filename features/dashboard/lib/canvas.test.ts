import { JOB_STATUS } from '@/shared/lib/job-status';
import { describe, expect, it } from 'vitest';
import type { GraphView, ViewNode } from '../types';
import { isDrawable } from './canvas';

const view = (overrides: Partial<GraphView> = {}): GraphView => {
  return {
    repo_full_name: 'acme/api',
    parse_status: JOB_STATUS.done,
    graph_version: 'abc123',
    nodes: [{ id: 'acme/api' } as ViewNode],
    edges: [],
    containment: [],
    overflows: [],
    expanded: [],
    truncated: false,
    ...overrides,
  };
};

describe('isDrawable', () => {
  it('holds back what a first index has saved so far, running or stopped part way', () => {
    expect(isDrawable(view({ graph_version: null, parse_status: JOB_STATUS.inProgress })))
      .toBe(false);
    expect(isDrawable(view({ graph_version: null, parse_status: JOB_STATUS.failed }))).toBe(false);
  });

  it('keeps the last graph up while a re-index runs or after it failed', () => {
    expect(isDrawable(view({ parse_status: JOB_STATUS.inProgress }))).toBe(true);
    expect(isDrawable(view({ parse_status: JOB_STATUS.failed }))).toBe(true);
  });

  it('draws a finished graph, unless it is empty', () => {
    expect(isDrawable(view())).toBe(true);
    expect(isDrawable(view({ graph_version: null }))).toBe(true);
    expect(isDrawable(view({ nodes: [] }))).toBe(false);
  });
});
