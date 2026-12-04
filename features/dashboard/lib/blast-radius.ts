import type { ViewNode } from '../types';

/** The blast radius `error_code`s that are answers, not failures: retrying won't change them. */
export const BLAST_RADIUS_ERROR = {
  /** switched off on this server: show nothing at all */
  unavailable: 'blast_radius_unavailable',
  /** not in the repo's latest index */
  fileNotFound: 'file_not_found',
} as const;

/** The file to ask about for a node: a file itself, or the file a symbol is defined in. */
export function blastRadiusPath(node: Pick<ViewNode, 'label' | 'path'> | undefined): string | null {
  if (!node || (node.label !== 'File' && node.label !== 'Symbol')) {
    return null;
  }
  return node.path;
}
