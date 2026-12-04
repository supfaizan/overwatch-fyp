'use client';

import { ApiError } from '@/shared/api/envelope';
import Banner from '@/shared/components/banner';
import Button from '@/shared/components/button';
import Skeleton from '@/shared/components/skeleton';
import Tooltip from '@/shared/components/tooltip';
import { cn } from '@/shared/lib/cn';
import { X } from '@phosphor-icons/react/ssr';
import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { useBlastRadius } from '../hooks';
import { ancestorsOf } from '../lib/ancestors';
import { BLAST_RADIUS_ERROR } from '../lib/blast-radius';
import { useViewStore } from '../store';
import type { BlastRadius } from '../types';

const RANKING: Record<BlastRadius['ranked_by'], string> = {
  rules: 'Ranked by rules',
  model: 'Ranked by a learned model',
};
const LOADING_ROWS = 3;

/** A row was clicked: its file is being shown, so the list stays on the file it was asked for. */
type Pin = { subject: string; from: string | null; ids: string[] };

/**
 * The files most likely to need changing with `path` (the selected file, or a selected symbol's
 * file), and why. Shows nothing without a path, before the first answer, or when the server has the
 * feature switched off. Clicking a file shows it on the diagram (files the diagram doesn't have, like
 * config files, are listed but not clickable); Escape or × hides the panel until another file is
 * selected.
 */
export default function BlastRadiusPanel({ repo, path }: { repo: string; path: string | null }) {
  const selected = useViewStore((state) => {
    return state.selected;
  });
  const [pin, setPin] = useState<Pin | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const titleId = useId();

  // the focus lands on the file, or on the closed folder standing in for it; anything else unpins
  const pinned = pin !== null && (selected === pin.from || pin.ids.some((id) => {
    return id === selected;
  }));
  if (pin && !pinned) {
    setPin(null);
  }
  const subject = pinned ? pin.subject : path;
  // hidden only for the file it was hidden on: selecting another brings it back
  if (dismissed !== null && dismissed !== subject) {
    setDismissed(null);
  }
  const { data, isPending, isPlaceholderData, isError, error, refetch } = useBlastRadius(
    repo,
    subject,
  );

  const errorCode = error instanceof ApiError ? error.errorCode : null;
  // the first answer may well be that the feature is off, so nothing shows until it's in
  if (
    subject === null || dismissed === subject || errorCode === BLAST_RADIUS_ERROR.unavailable
    || isPending
  ) {
    return null;
  }

  const show = (file: string) => {
    // ids are path-derived, so the file can be found and its folders opened without a lookup
    const nodeId = `${repo}:${file}`;
    const ancestors = ancestorsOf(nodeId, repo);
    setPin({ subject, from: selected, ids: [nodeId, ...ancestors] });
    useViewStore.getState().focus(nodeId, ancestors);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDismissed(subject);
    }
  };

  let body: ReactNode;
  if (data && !isPlaceholderData) {
    body = data.files.length === 0
      ? <Quiet>Nothing stands out as changing with it.</Quiet>
      : (
        <ol className="flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5">
          {data.files.map((file) => {
            const current = selected === `${repo}:${file.path}`;
            const slash = file.path.lastIndexOf('/');
            const label = (
              <>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{file.path.slice(slash + 1)}</span>
                  {slash > 0 && (
                    <span className="text-muted">{` ${file.path.slice(0, slash)}`}</span>
                  )}
                </span>
                {/* the reasons say it in words; the share is for scanning down the list */}
                {file.co_changes > 0 && (
                  <span aria-hidden className="shrink-0 font-medium text-primary tabular-nums">
                    {Math.round(file.together_share * 100)}%
                  </span>
                )}
              </>
            );
            return (
              <li
                key={file.path}
                className={cn('rounded-md px-2 py-1.5', current && 'bg-fill-active')}
              >
                {file.on_diagram
                  ? (
                    <button
                      type="button"
                      title={`Show ${file.path} on the diagram`}
                      aria-current={current || undefined}
                      onClick={() => {
                        return show(file.path);
                      }}
                      className="flex w-full min-w-0 cursor-pointer items-baseline gap-2 rounded-sm text-left font-mono text-xs hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {label}
                    </button>
                  )
                  : (
                    <div
                      title={`${file.path} isn't code the diagram shows`}
                      className="flex w-full min-w-0 items-baseline gap-2 font-mono text-xs"
                    >
                      {label}
                    </div>
                  )}
                {file.reasons.length > 0 && (
                  <ul className="mt-0.5 flex flex-col gap-0.5 text-xs text-muted">
                    {file.reasons.map((reason) => {
                      return <li key={reason}>{reason}</li>;
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      );
  } else if (isError) {
    body = errorCode === BLAST_RADIUS_ERROR.fileNotFound
      ? (
        <Quiet>
          This file isn't in the latest index, so there's nothing to compare it with yet.
        </Quiet>
      )
      : (
        <Banner
          type="error"
          className="m-2 px-3 py-2 text-xs"
          action={
            <Button
              size="sm"
              onClick={() => {
                return refetch();
              }}
            >
              Retry
            </Button>
          }
        >
          {error.message}
        </Banner>
      );
  } else {
    body = (
      <div aria-busy className="flex flex-col gap-1.5 p-3">
        {Array.from({ length: LOADING_ROWS }, (_, index) => {
          return <Skeleton key={index} className="h-8" />;
        })}
      </div>
    );
  }

  const name = subject.slice(subject.lastIndexOf('/') + 1);
  let ranking: string | null = null;
  if (data && !isPlaceholderData) {
    const { ranked_by, history_commits, file_commits } = data;
    ranking = history_commits === 0
      ? `${RANKING[ranked_by]}. Still reading the commit history, so this may change.`
      : `${RANKING[ranked_by]} · ${file_commits} of ${history_commits} commits changed it`;
  }

  return (
    // clear of the zoom controls in the bottom-left corner; only the panel itself takes the pointer
    <div className="pointer-events-none absolute top-3 bottom-28 left-3 flex max-w-2/3 flex-col">
      <section
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="pointer-events-auto flex max-h-full min-h-0 w-72 max-w-full flex-col rounded-lg border border-border bg-surface/95 shadow-sm backdrop-blur-sm"
      >
        <header className="flex items-start gap-2 border-b border-border py-1.5 pr-1.5 pl-3">
          <div className="min-w-0 flex-1 py-0.5">
            <h2 id={titleId} className="text-xs font-medium">Likely to change with</h2>
            <p title={subject} className="truncate font-mono text-xs text-muted">{name}</p>
          </div>
          <Tooltip content="Hide">
            <Button
              size="sm"
              variant="tertiary"
              iconOnly
              aria-label="Hide likely changes"
              onClick={() => {
                return setDismissed(subject);
              }}
            >
              <X />
            </Button>
          </Tooltip>
        </header>
        {body}
        {ranking && (
          <p aria-live="polite" className="border-t border-border px-3 py-1.5 text-xs text-muted">
            {ranking}
          </p>
        )}
      </section>
    </div>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="px-3 py-2 text-xs text-muted">{children}</p>;
}
