import { describe, expect, it } from 'vitest';
import { evidenceHref, isAwaitingReview, matchLabel } from './lib';
import type { Evidence, HistoryEntry } from './types';

const evidence = (overrides: Partial<Evidence> = {}): Evidence => {
  return {
    id: 'e1',
    kind: 'document',
    ref_id: 'p1',
    quote: 'q',
    stance: 'supports',
    note: null,
    title: 'PRD',
    external_url: null,
    board_id: null,
    item_key: null,
    added_by: 'u1',
    added_at: '2026-10-01T00:00:00Z',
    state: 'current',
    source_synced_at: null,
    match: null,
    ...overrides,
  };
};

describe('evidenceHref', () => {
  it('opens a page by id and a board item on its board', () => {
    expect(evidenceHref(evidence())).toBe('/documents/p1');
    expect(evidenceHref(evidence({ kind: 'work_item', board_id: 'b1', item_key: 'KAN-4' })))
      .toBe('/board?board=b1&item=KAN-4');
  });

  it('has no in-app page for a chat conversation', () => {
    expect(evidenceHref(evidence({ kind: 'chat_thread' }))).toBeNull();
  });

  it('has no in-app page for a meeting', () => {
    expect(evidenceHref(evidence({ kind: 'meeting' }))).toBeNull();
  });
});

describe('matchLabel', () => {
  it('says why a check read the source', () => {
    expect(matchLabel({ reason: 'mentioned', detail: 'DEV-12' })).toBe('mentions DEV-12');
    expect(matchLabel({ reason: 'linked', detail: null })).toBe('linked to a quoted item');
    expect(matchLabel({ reason: 'similar', detail: '0.71' })).toBe('similar in meaning');
  });
});

describe('isAwaitingReview', () => {
  const entry: HistoryEntry = { status: 'open', by: 'u1', at: '2026-10-01T00:00:00Z', note: null };

  it('holds for a proposal the AI or a connected AI tool drafted, until someone settles it', () => {
    const drafted = { evidence: [evidence()], history: [entry] };
    expect([
      isAwaitingReview({ ...drafted, origin: 'suggested', status: 'proposed' }),
      isAwaitingReview({ ...drafted, origin: 'agent', status: 'proposed' }),
      isAwaitingReview({ ...drafted, origin: 'agent', status: 'accepted' }),
      isAwaitingReview({ ...drafted, origin: 'manual', status: 'proposed' }),
    ]).toEqual([true, true, false, false]);
  });

  it('holds for an open question the AI found in a meeting, until someone moves it', () => {
    const question = {
      origin: 'suggested',
      status: 'open',
      evidence: [evidence({ kind: 'meeting' })],
      history: [entry],
    } as const;
    expect([
      isAwaitingReview({ ...question, evidence: [...question.evidence], history: [entry] }),
      isAwaitingReview({ ...question, evidence: [...question.evidence], history: [entry, entry] }),
      // tracked from Slack by someone's click, so it's theirs
      isAwaitingReview({
        ...question,
        evidence: [evidence({ kind: 'chat_thread' })],
        history: [entry],
      }),
    ]).toEqual([true, false, false]);
  });
});
