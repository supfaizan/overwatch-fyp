'use client';

import Banner from '@/shared/components/banner';
import Button from '@/shared/components/button';
import ConfirmDialog from '@/shared/components/confirm-dialog';
import Spinner from '@/shared/components/spinner';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useCancelIndex } from './hooks';
import { elapsedText, isLagging, progressText, slowText } from './lib';
import type { IndexProgress as Progress } from './types';

type IndexProgressProps = {
  repoFullName: string;
  /** The repo's `progress`; none while the index is queued and not yet running. */
  progress: Progress | null | undefined;
  /** No graph yet, so stopping leaves nothing to show: the confirmation says so. */
  firstIndex: boolean;
  /** When the status was last fetched (TanStack Query's `dataUpdatedAt`): an old one means a slow connection. */
  updatedAt: number;
};

const subscribeOnline = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

/**
 * A running index: its step and time so far, a way to stop it, and why it might be slow.
 * - Indexing runs on the server: reloading or leaving the page never stops it, and this picks up where it is.
 * - Says when our side is slow (a service the index waits on) apart from when the user's connection is.
 */
export default function IndexProgress(
  { repoFullName, progress, firstIndex, updatedAt }: IndexProgressProps,
) {
  const cancel = useCancelIndex();
  const online = useSyncExternalStore(subscribeOnline, () => {
    return navigator.onLine;
  }, () => {
    return true;
  });
  // ticks the time so far between status checks, and notices when they stop coming
  const [now, setNow] = useState(() => {
    return Date.now();
  });
  useEffect(() => {
    const timer = window.setInterval(() => {
      return setNow(Date.now());
    }, 1_000);
    return () => {
      return window.clearInterval(timer);
    };
  }, []);

  const stopping = progress?.cancel_requested === true || cancel.isSuccess;
  const sinceUpdate = Math.max(0, Math.floor((now - updatedAt) / 1_000));

  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex items-center gap-2">
        <Spinner aria-hidden className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate">
          {stopping ? 'Stopping…' : progressText(progress)}
        </span>
        {progress && (
          <span className="shrink-0 text-muted tabular-nums">
            {elapsedText(progress.elapsed_seconds + sinceUpdate)}
          </span>
        )}
        {/* only a running index can be stopped; a queued one starts in a moment */}
        {progress && !stopping && (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="tertiary" aria-label={`Stop indexing ${repoFullName}`}>
                Stop
              </Button>
            }
            title={`Stop indexing ${repoFullName}?`}
            description={firstIndex
              ? 'Nothing has been drawn yet, so there will be no diagram until you index it again.'
              : 'The diagram stays as it was before this re-index. You can re-index any time.'}
            confirmLabel="Stop indexing"
            pending={cancel.isPending}
            onConfirm={(close) => {
              return cancel.mutate(repoFullName, { onSuccess: close, onError: close });
            }}
          />
        )}
      </div>
      {!online
        ? (
          <Banner type="warning">
            You&apos;re offline. Indexing keeps going on our server, and this updates when
            you&apos;re back.
          </Banner>
        )
        : isLagging(updatedAt, now) && (
          <Banner>
            Your connection is slow, so updates may lag.
          </Banner>
        )}
      {progress?.slow && !stopping && <Banner type="warning">{slowText(progress.slow)}</Banner>}
    </div>
  );
}
