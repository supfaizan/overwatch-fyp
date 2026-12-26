import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALT_MAX_LENGTH,
  altFromFileName,
  clampImageWidth,
  createAutosave,
  IMAGE_SIZE,
  IMAGE_WIDTH,
  imageAlt,
  LEFT_RETRIES,
  markdownAlt,
  readingMinutes,
  SAVE_STATUS,
  type SaveStatus,
  sourceName,
  syncLabel,
  withImageLinks,
} from './lib';

const CONFLICT = new Error('conflict');

function setup(save: (content: string) => Promise<void>, read: () => string | null = () => {
  return 'content';
}) {
  const statuses: SaveStatus[] = [];
  const autosave = createAutosave({
    delay: 1000,
    retryDelay: 5000,
    read,
    save,
    isConflict: (e) => {
      return e === CONFLICT;
    },
    onStatus: (s) => {
      return statuses.push(s);
    },
  });
  return { autosave, statuses };
}

/** A save that waits until `finish` is called. */
function pendingSave() {
  const finishes: (() => void)[] = [];
  const save = vi.fn((_content: string) => {
    return new Promise<void>((resolve) => {
      return finishes.push(resolve);
    });
  });
  return {
    save,
    finish: () => {
      return finishes.shift()?.();
    },
  };
}

describe('createAutosave', () => {
  beforeEach(() => {
    return vi.useFakeTimers();
  });
  afterEach(() => {
    return vi.useRealTimers();
  });

  it('saves once after typing pauses', async () => {
    const save = vi.fn(() => {
      return Promise.resolve();
    });
    const { autosave, statuses } = setup(save);

    autosave.change();
    await vi.advanceTimersByTimeAsync(600);
    autosave.change();
    await vi.advanceTimersByTimeAsync(999);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.saved);
  });

  it('never overlaps saves, and sends edits made during one with the next', async () => {
    const { save, finish } = pendingSave();
    const { autosave, statuses } = setup(save);

    autosave.change();
    await vi.advanceTimersByTimeAsync(1000);
    autosave.change();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.dirty);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(2);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.saved);
  });

  it('stops on a conflict until resumed', async () => {
    const save = vi.fn().mockRejectedValueOnce(CONFLICT).mockResolvedValue(undefined);
    const { autosave, statuses } = setup(save);

    autosave.change();
    await vi.advanceTimersByTimeAsync(1000);
    autosave.change();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.conflict);
    expect(save).toHaveBeenCalledTimes(1);
    expect(autosave.hasUnsaved()).toBe(true);

    await autosave.resume();
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.saved);
  });

  it('retries a failed save', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const { autosave, statuses } = setup(save);

    autosave.change();
    await vi.advanceTimersByTimeAsync(1000);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.error);
    await vi.advanceTimersByTimeAsync(5000);

    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.saved);
  });

  it('flushes at once and does nothing when there is nothing to save', async () => {
    const save = vi.fn(() => {
      return Promise.resolve();
    });
    const { autosave } = setup(save);

    await autosave.flush();
    autosave.change();
    await autosave.flush();

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves an edit made during a save when the page is left before that save finishes', async () => {
    const { save, finish } = pendingSave();
    let page: string | null = 'first';
    const { autosave } = setup(save, () => {
      return page;
    });

    autosave.change();
    await vi.advanceTimersByTimeAsync(1000);
    page = 'second';
    autosave.change();
    void autosave.leave();
    page = null;
    finish();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(save.mock.calls).toEqual([['first'], ['second']]);
  });

  it('saves at once when the page is left, and nothing once it is saved', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { autosave } = setup(save);

    autosave.change();
    await autosave.leave();
    await autosave.leave();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('retries a failed save made on leaving with the edits as they were left', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    let page: string | null = 'edits';
    const { autosave, statuses } = setup(save, () => {
      return page;
    });

    autosave.change();
    void autosave.leave();
    page = null;
    await vi.advanceTimersByTimeAsync(20_000);

    expect(save.mock.calls).toEqual([['edits'], ['edits']]);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.saved);
  });

  it('gives up on a page that was left once its save keeps failing', async () => {
    const save = vi.fn().mockRejectedValue(new Error('gone'));
    const { autosave, statuses } = setup(save);

    autosave.change();
    void autosave.leave();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(save).toHaveBeenCalledTimes(1 + LEFT_RETRIES);
    expect(statuses.at(-1)).toBe(SAVE_STATUS.error);
  });
});

describe('readingMinutes', () => {
  it('counts words at 200 a minute, at least one', () => {
    expect(readingMinutes(null)).toBe(1);
    expect(readingMinutes('# Title\n\n**short** note')).toBe(1);
    expect(readingMinutes(Array(1000).fill('word').join(' '))).toBe(5);
  });
});

describe('withImageLinks', () => {
  it('gives uploaded images fresh links and drops ones that never finished uploading', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { attachmentId: 'a1', src: 'https://old' } },
        { type: 'image', attrs: { attachmentId: 'gone', src: 'https://old' } },
        { type: 'image', attrs: { attachmentId: null, src: 'blob:http://x/1' } },
        { type: 'image', attrs: { attachmentId: null, src: 'https://pasted.example/a.png' } },
        {
          type: 'blockquote',
          content: [{ type: 'image', attrs: { attachmentId: 'a1', src: 'x' } }],
        },
      ],
    };

    const out = withImageLinks(doc, { a1: 'https://fresh' });

    expect(
      out.content?.map((n) => {
        return n.attrs?.src ?? n.type;
      }),
    ).toEqual([
      'https://fresh',
      'https://pasted.example/a.png',
      'blockquote',
    ]);
    expect(out.content?.[2].content?.[0].attrs?.src).toBe('https://fresh');
  });

  it("keeps an image's size and alt text", () => {
    const doc = {
      type: 'doc',
      content: [{
        type: 'image',
        attrs: { attachmentId: 'a1', src: 'x', width: 50, alt: 'Diagram' },
      }],
    };

    expect(withImageLinks(doc, { a1: 'https://fresh' }).content?.[0].attrs).toMatchObject({
      src: 'https://fresh',
      width: 50,
      alt: 'Diagram',
    });
  });
});

describe('image sizes', () => {
  it('keeps widths within the column, in whole percents', () => {
    expect(clampImageWidth(3)).toBe(IMAGE_WIDTH.min);
    expect(clampImageWidth(140)).toBe(IMAGE_WIDTH.max);
    expect(clampImageWidth(42.6)).toBe(43);
    expect(clampImageWidth(Number.NaN)).toBe(IMAGE_WIDTH.max);
  });

  it('offers only sizes the handles could reach', () => {
    for (const width of Object.values(IMAGE_SIZE)) {
      expect(width === null || clampImageWidth(width) === width).toBe(true);
    }
  });
});

describe('alt text', () => {
  it('is one trimmed line, capped, and empty means decorative', () => {
    expect(imageAlt('  A  diagram\nof the graph ')).toBe('A diagram of the graph');
    expect(imageAlt('   ')).toBeNull();
    expect(imageAlt('x'.repeat(ALT_MAX_LENGTH + 20))).toHaveLength(ALT_MAX_LENGTH);
  });

  it('starts as the file name without its extension', () => {
    expect(altFromFileName('architecture-diagram.png')).toBe('architecture-diagram');
    expect(altFromFileName('photo.final.jpeg')).toBe('photo.final');
    expect(altFromFileName('.png')).toBeNull();
  });

  it('cannot break out of a markdown image', () => {
    expect(markdownAlt('a [b] \\c')).toBe('a \\[b\\] \\\\c');
    expect(markdownAlt(null)).toBe('');
  });
});

describe('syncLabel', () => {
  const now = Date.parse('2026-10-14T12:00:00Z');
  const mirrored = {
    source: 'confluence',
    push_state: 'none' as const,
    push_error: null,
    synced_at: '2026-10-14T11:55:00Z',
  };

  it('says how a mirrored page stands with its source', () => {
    expect(syncLabel({ ...mirrored, source: 'native', push_state: null }, now)).toBeNull();
    expect(syncLabel(mirrored, now)).toBe('Synced with Confluence 5 minutes ago');
    expect(syncLabel({ ...mirrored, synced_at: null }, now)).toBe('From Confluence');
    expect(syncLabel({ ...mirrored, push_state: 'pending' }, now)).toBe(
      'Saving to Confluence shortly',
    );
    expect(
      syncLabel({
        ...mirrored,
        push_state: 'pending',
        push_error: "Confluence isn't connected for editing",
      }, now),
    ).toBe(
      "Not saved to Confluence yet: Confluence isn't connected for editing",
    );
    expect(syncLabel({ ...mirrored, push_state: 'conflict' }, now)).toBe(
      'Changed in Confluence too',
    );
  });

  it('names sources it has no name for by their id', () => {
    expect(sourceName('notion')).toBe('Notion');
  });
});
