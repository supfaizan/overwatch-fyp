'use client';

import { ApiError } from '@/shared/api/envelope';
import Banner from '@/shared/components/banner';
import Button from '@/shared/components/button';
import Skeleton from '@/shared/components/skeleton';
import Tooltip from '@/shared/components/tooltip';
import { cn } from '@/shared/lib/cn';
import { Code, X } from '@phosphor-icons/react/ssr';
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react';
import { useBlastRadius, useViewOptions } from '../hooks';
import { ancestorsOf } from '../lib/ancestors';
import { BLAST_RADIUS_ERROR, type Pin, stillPinned } from '../lib/blast-radius';
import { useViewStore } from '../store';
import type { BlastRadius, BlastRadiusFile } from '../types';

const RANKING: Record<BlastRadius['ranked_by'], string> = {
  rules: 'Ranked by rules',
  model: 'Ranked by a learned model',
};
const LOADING_ROWS = 3;

/** What clicking a row does; without `onClick` the row isn't clickable and `title` says why. */
type RowAction = { title: string; onClick?: () => void; current?: boolean };

/**
 * The files most likely to need changing with `path` (the selected file, or a selected symbol's
 * file), and why. Shows nothing without a path, before the first answer, or when the server has the
 * feature switched off. Clicking a file shows it on the diagram (files the diagram doesn't have, like
 * config files, are listed but not clickable); Escape or × hides the panel until another file is
 * selected. Show code reads the file the list is about. `hidden` keeps it out of sight but mounted
 * (the code viewer covers it), so it comes back as it was.
 */
export default function BlastRadiusPanel(
  { repo, path, hidden = false, onShowCode }: {
    repo: string;
    path: string | null;
    hidden?: boolean;
    /** opens a file in the code viewer; without it there's no Show code button */
    onShowCode?: (path: string) => void;
  },
) {
  const selected = useViewStore((state) => {
    return state.selected;
  });
  const picks = useViewStore((state) => {
    return state.picks;
  });
  const [pin, setPin] = useState<Pin | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const titleId = useId();

  // a row's focus lands on its file, or the closed folder standing in for it; a click anywhere unpins
  const pinned = pin !== null && stillPinned(pin, selected, picks);
  if (pin && !pinned) {
    setPin(null);
  }
  const subject = pinned ? pin.subject : path;
  // hidden only for the file it was hidden on: selecting another brings it back
  if (dismissed !== null && dismissed !== subject) {
    setDismissed(null);
  }
  const { data: options } = useViewOptions();
  const query = useBlastRadius(repo, subject);

  const errorCode = query.error instanceof ApiError ? query.error.errorCode : null;
  // up at once, loading, when the options say it's on; a server switched off since answers unavailable
  if (
    hidden || subject === null || dismissed === subject || options?.blast_radius_enabled !== true
    || errorCode === BLAST_RADIUS_ERROR.unavailable
  ) {
    return null;
  }

  const show = (file: string) => {
    // ids are path-derived, so the file can be found and its folders opened without a lookup
    const nodeId = `${repo}:${file}`;
    const ancestors = ancestorsOf(nodeId, repo);
    setPin({ subject, from: selected, ids: [nodeId, ...ancestors], picks });
    useViewStore.getState().focus(nodeId, ancestors);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDismissed(subject);
    }
  };

  const name = subject.slice(subject.lastIndexOf('/') + 1);
  return (
    // clear of the zoom controls in the bottom-left corner; only the panel and its button take the
    // pointer, and on a narrow canvas the panel gives way so both still fit
    <div className="pointer-events-none absolute top-3 bottom-28 left-3 flex max-w-2/3 items-start gap-2">
      <section
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="pointer-events-auto flex max-h-full min-h-0 w-72 min-w-0 flex-col rounded-lg border border-border bg-surface/95 shadow-sm backdrop-blur-sm"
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
        <BlastRadiusFiles
          query={query}
          action={(file) => {
            const current = selected === `${repo}:${file.path}`;
            return file.on_diagram
              ? {
                title: `Show ${file.path} on the diagram`,
                onClick: () => {
                  return show(file.path);
                },
                current,
              }
              : { title: `${file.path} isn't code the diagram shows`, current };
          }}
        />
      </section>
      {/* beside the panel, after it in the tab order as it reads */}
      {onShowCode && (
        <Button
          size="sm"
          title={`Show the code of ${subject}`}
          onClick={() => {
            return onShowCode(subject);
          }}
          className="pointer-events-auto shrink-0"
        >
          <Code /> Show code
        </Button>
      )}
    </div>
  );
}

/**
 * "Likely to change with" for the file open in the code viewer: a slim column beside the code, stacked
 * under it on narrow screens. Clicking a file reads it in the viewer instead, whole; any file, since the
 * viewer reads by path. Shows nothing when the server has the feature switched off.
 */
export function BlastRadiusColumn(
  { repo, path, onRead }: { repo: string; path: string; onRead: (path: string) => void },
) {
  const { data: options } = useViewOptions();
  const query = useBlastRadius(repo, path);
  const column = useRef<HTMLElement>(null);
  const titleId = useId();

  const errorCode = query.error instanceof ApiError ? query.error.errorCode : null;
  // the hook never asks a server that hasn't said it's on, so until it has, nothing shows
  if (options?.blast_radius_enabled !== true || errorCode === BLAST_RADIUS_ERROR.unavailable) {
    return null;
  }

  return (
    <section
      ref={column}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex max-h-1/3 min-h-0 shrink-0 flex-col rounded-md border border-border bg-background outline-none focus-visible:outline-2 focus-visible:outline-primary lg:max-h-none lg:w-64"
    >
      <h3 id={titleId} className="border-b border-border px-3 py-2 text-xs font-medium">
        Likely to change with
      </h3>
      {/* a new list starts at its top */}
      <BlastRadiusFiles
        key={path}
        query={query}
        action={(file) => {
          return {
            title: `Read ${file.path}`,
            onClick: () => {
              // the clicked row is about to go: keep the keyboard in the column, on its new list
              column.current?.focus();
              onRead(file.path);
            },
          };
        }}
      />
    </section>
  );
}

/**
 * The files a blast radius `query` found, with their reasons and how they were ranked: or that there are
 * none, why it failed, or placeholder rows while it loads. `action` says what clicking each one does.
 */
function BlastRadiusFiles(
  { query, action }: {
    query: ReturnType<typeof useBlastRadius>;
    action: (file: BlastRadiusFile) => RowAction;
  },
) {
  const { data, isPlaceholderData, isError, error, refetch } = query;
  const errorCode = error instanceof ApiError ? error.errorCode : null;

  let body: ReactNode;
  if (data && !isPlaceholderData) {
    body = data.files.length === 0
      ? <Quiet>Nothing stands out as changing with it.</Quiet>
      : (
        <ol className="flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5">
          {data.files.map((file) => {
            const { title, onClick, current = false } = action(file);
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
                {onClick
                  ? (
                    <button
                      type="button"
                      title={title}
                      aria-current={current || undefined}
                      onClick={onClick}
                      className="flex w-full min-w-0 cursor-pointer items-baseline gap-2 rounded-sm text-left font-mono text-xs hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {label}
                    </button>
                  )
                  : (
                    <div
                      title={title}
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
      // there but unseen for a moment, so a quick answer doesn't flash it and the size doesn't jump
      <div
        aria-busy
        className="flex flex-col gap-1.5 p-3 animate-in fade-in-0 delay-150 fill-mode-backwards"
      >
        {Array.from({ length: LOADING_ROWS }, (_, index) => {
          return <Skeleton key={index} className="h-8" />;
        })}
      </div>
    );
  }

  let ranking: string | null = null;
  if (data && !isPlaceholderData) {
    const { ranked_by, history_commits, file_commits } = data;
    ranking = history_commits === 0
      ? `${RANKING[ranked_by]}. Still reading the commit history, so this may change.`
      : `${RANKING[ranked_by]} · ${file_commits} of ${history_commits} commits changed it`;
  }

  return (
    <>
      {body}
      {ranking && (
        <p aria-live="polite" className="border-t border-border px-3 py-1.5 text-xs text-muted">
          {ranking}
        </p>
      )}
    </>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="px-3 py-2 text-xs text-muted">{children}</p>;
}
