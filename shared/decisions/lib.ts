import {
  CHECK_MATCH,
  type CheckInterval,
  type Decision,
  DECISION_ORIGIN,
  DECISION_STATUS,
  type DecisionStatus,
  type Evidence,
  EVIDENCE_KIND,
  EVIDENCE_STATE,
  type EvidenceState,
} from './types';

export const STATUS_LABELS: Record<DecisionStatus, string> = {
  open: 'Open',
  proposed: 'Proposed',
  accepted: 'Accepted',
  rejected: 'Rejected',
  superseded: 'Superseded',
};

export const STATUS_TAGS: Record<DecisionStatus, 'default' | 'primary' | 'success' | 'danger'> = {
  open: 'default',
  proposed: 'primary',
  accepted: 'success',
  rejected: 'danger',
  superseded: 'default',
};

export const CHECK_INTERVAL_LABELS: Record<CheckInterval, string> = {
  30: 'Every 30 minutes',
  60: 'Every hour',
  720: 'Every 12 hours',
  1440: 'Every 24 hours',
};

export const EVIDENCE_STATE_LABELS: Record<EvidenceState, string> = {
  current: 'Up to date',
  changed: 'Source edited since',
  quote_missing: 'No longer in the source',
  source_gone: 'Source deleted',
};

/** Why an automatic check read the source, e.g. "mentions DEV-12". */
export function matchLabel({ reason, detail }: NonNullable<Evidence['match']>): string {
  switch (reason) {
    case CHECK_MATCH.quoted:
      return 'quoted by this decision';
    case CHECK_MATCH.linked:
      return detail ? `linked to ${detail}` : 'linked to a quoted item';
    case CHECK_MATCH.mentioned:
      return detail ? `mentions ${detail}` : 'mentions a quoted source';
    case CHECK_MATCH.similar:
      return 'similar in meaning';
  }
}

const BROKEN: EvidenceState[] = [EVIDENCE_STATE.quoteMissing, EVIDENCE_STATE.sourceGone];

/** Whether the evidence's source no longer says what it was quoted for. */
export function isBroken(evidence: Evidence): boolean {
  return BROKEN.includes(evidence.state);
}

/**
 * Drafted by AI, or an open question it found in a meeting, and not settled yet: it can be dismissed as
 * "not a decision" rather than rejected and kept.
 */
export function isAwaitingReview(
  { origin, status, evidence, history }: Pick<
    Decision,
    'origin' | 'status' | 'evidence' | 'history'
  >,
): boolean {
  if (status === DECISION_STATUS.open) {
    return origin === DECISION_ORIGIN.suggested && evidence[0]?.kind === EVIDENCE_KIND.meeting
      && history.length === 1;
  }
  return origin !== DECISION_ORIGIN.manual && status === DECISION_STATUS.proposed;
}

export function hasBrokenEvidence(decision: Decision): boolean {
  return decision.evidence.some(isBroken);
}

/** Today as an ISO date in the viewer's time zone, to compare review dates with. */
export function localToday(): string {
  return new Date().toLocaleDateString('en-CA');
}

/** Where a piece of evidence opens in the app: its page, or its item on the board it's on; null for a chat
 * conversation, which only opens at its source. */
export function evidenceHref(evidence: Evidence): string | null {
  if (evidence.kind === EVIDENCE_KIND.document) {
    return `/documents/${evidence.ref_id}`;
  }
  if (evidence.kind === EVIDENCE_KIND.chatThread || evidence.kind === EVIDENCE_KIND.meeting) {
    return null;
  }
  // the board's address params (features/board): which board, and which item is open
  const params = new URLSearchParams({
    ...(evidence.board_id && { board: evidence.board_id }),
    item: evidence.item_key ?? '',
  });
  return `/board?${params}`;
}
