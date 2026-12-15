/** A file to read in the code viewer: whole, or at a symbol's lines. */
export type Source = { path: string; lines?: { start: number; end: number } };

/**
 * One sitting of the code viewer: the file on screen, and the ones read before it, newest last.
 * Switching to a related file stacks the shown one; Back steps down one at a time, so the first file
 * comes back at the lines it was opened at.
 */
export type Trail = { shown: Source; before: Source[] };

/** Reads `path` whole next, keeping what was shown to go back to. */
export function readNext(trail: Trail, path: string): Trail {
  return { shown: { path }, before: [...trail.before, trail.shown] };
}

/** Back to the file shown before this one; the first file has nothing to go back to. */
export function readBack(trail: Trail): Trail {
  const previous = trail.before.at(-1);
  if (!previous) {
    return trail;
  }
  return { shown: previous, before: trail.before.slice(0, -1) };
}
