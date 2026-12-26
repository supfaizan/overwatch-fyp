'use client';

import Banner from '@/shared/components/banner';
import Button from '@/shared/components/button';
import Card from '@/shared/components/card';
import Checkbox from '@/shared/components/checkbox';
import Spinner from '@/shared/components/spinner';
import {
  ArrowRight,
  ArrowUUpLeft,
  CheckCircle,
  Circle,
  MinusCircle,
  WarningCircle,
} from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { useState } from 'react';
import { useApplyMoves, useCancelMoves, useUndoMoves } from '../hooks';
import { movesTitle, retryableMoves } from '../lib';
import type { TicketMove, TicketMoves } from '../types';

const STATE = {
  pending: { label: 'Not moved', icon: Circle, className: 'text-muted' },
  moved: { label: 'Moved', icon: CheckCircle, className: 'text-success' },
  failed: { label: 'Not moved', icon: WarningCircle, className: 'text-danger' },
  left_out: { label: 'Left out', icon: MinusCircle, className: 'text-muted' },
  undone: { label: 'Moved back', icon: ArrowUUpLeft, className: 'text-muted' },
};

/**
 * The tickets an answer moves. Ones the asker ordered have already moved, so it shows how each went,
 * with Undo and Retry; otherwise nothing moves until they approve, and any can be unticked first.
 */
export default function MovesCard({ moves }: { moves: TicketMoves }) {
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const apply = useApplyMoves();
  const undo = useUndoMoves();
  const cancel = useCancelMoves();

  if (moves.status === 'cancelled' || moves.status === 'expired') {
    return (
      <p className="px-1 text-xs text-muted">
        {moves.status === 'cancelled'
          ? 'Move cancelled.'
          : 'This move expired. Ask again to make it.'}
      </p>
    );
  }

  const waiting = moves.status === 'pending';
  const busy = moves.status === 'applying' || apply.isPending || undo.isPending;
  const chosen = moves.items.filter((item) => {
    return !leftOut.includes(item.item_id);
  });
  const retryable = retryableMoves(moves);
  const canUndo = moves.items.some((item) => {
    return item.state === 'moved';
  });
  const error = apply.error ?? undo.error ?? cancel.error;
  const run = (items: TicketMove[]) => {
    apply.mutate({
      id: moves.id,
      itemIds: items.map((item) => {
        return item.item_id;
      }),
    });
  };

  return (
    <Card className="flex w-full flex-col gap-3 text-sm">
      <header>
        <h3 className="font-semibold" aria-live="polite">{movesTitle(moves)}</h3>
        {waiting && <p className="text-xs text-muted">Nothing moves until you approve it.</p>}
      </header>
      <ul className="flex flex-col gap-2.5">
        {moves.items.map((item) => {
          const { label, icon: Icon, className } = STATE[item.state];
          return (
            <li key={item.item_id} className="flex items-start gap-2">
              {waiting
                ? (
                  <Checkbox
                    className="mt-0.5"
                    aria-label={`Move ${item.key}`}
                    checked={!leftOut.includes(item.item_id)}
                    disabled={busy}
                    onCheckedChange={(checked) => {
                      setLeftOut(
                        checked
                          ? leftOut.filter((id) => {
                            return id !== item.item_id;
                          })
                          : [...leftOut, item.item_id],
                      );
                    }}
                  />
                )
                : (
                  <Icon
                    weight="fill"
                    className={`mt-0.5 size-4 shrink-0 ${className}`}
                    aria-label={label}
                  />
                )}
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  <Link href={item.href} className="font-medium text-primary hover:underline">
                    {item.key}
                  </Link>{' '}
                  {item.title}
                </p>
                <p className="flex flex-wrap items-center gap-1 text-xs text-muted">
                  {item.state === 'undone' ? item.to : item.from}
                  <ArrowRight className="size-3" aria-label="to" />
                  {item.state === 'undone' ? item.from : item.to}
                </p>
                {item.error && <p className="text-xs text-danger">{item.error}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {error && <Banner type="error" className="text-xs">{error.message}</Banner>}
      {busy && !waiting && <Spinner className="size-4 self-end text-muted" />}
      {waiting && (
        <footer className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="tertiary"
            loading={cancel.isPending}
            disabled={busy}
            onClick={() => {
              return cancel.mutate(moves.id);
            }}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            loading={busy}
            disabled={chosen.length === 0 || cancel.isPending}
            onClick={() => {
              return run(chosen);
            }}
          >
            {`Move ${chosen.length} ${chosen.length === 1 ? 'ticket' : 'tickets'}`}
          </Button>
        </footer>
      )}
      {!waiting && !busy && (canUndo || retryable.length > 0) && (
        <footer className="flex justify-end gap-2">
          {canUndo && (
            <Button
              size="sm"
              variant="tertiary"
              onClick={() => {
                return undo.mutate(moves.id);
              }}
            >
              Undo
            </Button>
          )}
          {retryable.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                return run(retryable);
              }}
            >
              Retry
            </Button>
          )}
        </footer>
      )}
    </Card>
  );
}
