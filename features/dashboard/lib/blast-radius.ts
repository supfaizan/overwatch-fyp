import type { ViewNode } from '../types';

/** The blast radius `error_code`s that are answers, not failures: retrying won't change them. */
export const BLAST_RADIUS_ERROR = {
  /** switched off on this server: show nothing at all */
  unavailable: 'blast_radius_unavailable',
  /** not in the repo's latest index */
  fileNotFound: 'file_not_found',
} as const;

/** A row was clicked: its file is being shown, so the list stays on the file it was asked for. */
export type Pin = { subject: string; from: string | null; ids: string[]; picks: number };

/**
 * Whether the list stays on the file it was asked for: while the selection is where the row's click
 * left it (still `from`, or the file, or a closed folder standing in for it) and nothing has been
 * clicked since (`picks`, the store's count of clicks), not even the node the row's click went to.
 */
export function stillPinned(pin: Pin, selected: string | null, picks: number): boolean {
  return picks === pin.picks && (selected === pin.from || pin.ids.some((id) => {
    return id === selected;
  }));
}

/** The file to ask about for a node: a file itself, or the file a symbol is defined in. */
export function blastRadiusPath(node: Pick<ViewNode, 'label' | 'path'> | undefined): string | null {
  if (!node || (node.label !== 'File' && node.label !== 'Symbol')) {
    return null;
  }
  return node.path;
}
