import { API_URL } from '@/shared/api/envelope';
import { describe, expect, it } from 'vitest';
import {
  answerBlocks,
  answerMarkdown,
  changedTickets,
  draftMarkdown,
  githubFileUrl,
  githubLineUrl,
  keptMentions,
  lineRange,
  mentionQuery,
  movesTitle,
  parseServerSent,
  questionSegments,
  retryableMoves,
  safeImageSrc,
} from './lib';
import type { ChatMessage, CodeCitation, NodeRef, RecordRef, TicketMoves } from './types';

const node = (name: string, ref: string | null = null): NodeRef => {
  return {
    ref,
    node_id: `r:${name}`,
    module_id: 'r:m',
    name,
  };
};
const message = (
  role: ChatMessage['role'],
  text: string,
  nodes: NodeRef[],
  citations: CodeCitation[] = [],
  records: RecordRef[] = [],
): ChatMessage => {
  return {
    id: '1',
    role,
    text,
    nodes,
    citations,
    steps: [],
    follow_ups: [],
    ask: null,
    records,
    actions: [],
    proposals: [],
    grounded: true,
    created_at: '',
  };
};
const citation = (ref: string, start = 42, end = 58): CodeCitation => {
  return {
    ref,
    path: 'app/auth/service.py',
    commit_sha: 'a'.repeat(40),
    start_line: start,
    end_line: end,
    code: '',
    language: 'python',
    node_id: null,
  };
};

describe('answerMarkdown', () => {
  it("chips a step's text with the answer's own references", () => {
    const answer = message('assistant', 'Summary.', [node('login', 'n1'), node('verify', 'n2')], [
      citation('c1'),
    ]);

    expect(answerMarkdown(answer, 'hands off to verify [n2] [c1], not [n9]')).toBe(
      'hands off to `⟦n2⟧` `⟦c1⟧`, not',
    );
  });

  it('chips a cited ticket in place of its key', () => {
    const ticket: RecordRef = {
      ref: 'r1',
      kind: 'work_item',
      id: 'w1',
      title: 'Rate limit login',
      key: 'DEV-12',
      source: 'jira',
      status: 'In Progress',
      href: '/board?board=b1&item=DEV-12',
    };

    expect(
      answerMarkdown(message('assistant', 'DEV-12 [r1] does, [r2] is gone.', [], [], [ticket])),
    )
      .toBe('`⟦r1⟧` does, is gone.');
  });

  it('turns references into chips, taking the name written before them', () => {
    const login = node('login', 'n1');
    const verify = node('verify', 'n2');

    expect(
      answerMarkdown(
        message('assistant', '**login** [n1] calls `verify` [n2], see [n2].', [login, verify]),
      ),
    ).toBe(
      '`⟦n1⟧` calls `⟦n2⟧`, see `⟦n2⟧`.',
    );
  });

  it('drops a reference it has no node for and leaves code blocks alone', () => {
    const text = 'Use it here [n9].\n\n```js\nconst a = [n1];\n```';

    expect(answerMarkdown(message('assistant', text, [node('a', 'n1')]))).toBe(
      'Use it here.\n\n```js\nconst a = [n1];\n```',
    );
  });

  it('keeps markdown structure around chips', () => {
    expect(
      answerMarkdown(
        message('assistant', '- **Auth**: handled by verifyToken [n1]', [
          node('verifyToken', 'n1'),
        ]),
      ),
    ).toBe(
      '- **Auth**: handled by `⟦n1⟧`',
    );
  });
});

describe('questionSegments', () => {
  it('turns a question’s @-mentions into chips, longest name first', () => {
    const user = node('user');
    const userService = node('user_service');

    expect(questionSegments(message('user', 'does @user_service call @user?', [user, userService])))
      .toEqual([
        { type: 'text', text: 'does ' },
        { type: 'node', node: userService },
        { type: 'text', text: ' call ' },
        { type: 'node', node: user },
        { type: 'text', text: '?' },
      ]);
  });
});

describe('mentionQuery', () => {
  it('finds the @term at the caret', () => {
    expect(mentionQuery('what calls @handle_lo', 21)).toEqual({ term: 'handle_lo', start: 11 });
    expect(mentionQuery('@', 1)).toEqual({ term: '', start: 0 });
  });

  it('ignores an email-like @ and a finished mention', () => {
    expect(mentionQuery('mail a@b', 8)).toBeNull();
    expect(mentionQuery('@login and', 10)).toBeNull();
  });
});

describe('keptMentions', () => {
  it('keeps only the mentions still in the text, once each', () => {
    const login = { nodeId: 'r:login', name: 'login' };
    const auth = { nodeId: 'r:auth', name: 'auth' };

    expect(keptMentions('is @login used? @login', [login, auth, login])).toEqual([login]);
    expect(keptMentions('@login_v2', [login])).toEqual([]);
  });

  it('keeps one that ends a sentence, not one that became part of a longer name', () => {
    const login = { nodeId: 'r:login', name: 'login' };

    expect(keptMentions('Explain @login. Who calls it?', [login])).toEqual([login]);
    expect(keptMentions('Explain @login.', [login])).toEqual([login]);
    expect(keptMentions('Explain @login.ts', [login])).toEqual([]);
  });
});

describe('safeImageSrc', () => {
  const api = API_URL.replace(/\/$/, '');

  it('loads our attachments, relative or absolute, and inline raster data', () => {
    expect(safeImageSrc('/chat/attachments/a1.png')).toBe(`${api}/chat/attachments/a1.png`);
    expect(safeImageSrc(`${api}/chat/attachments/a1.png`)).toBe(`${api}/chat/attachments/a1.png`);
    expect(safeImageSrc('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo=',
    );
  });

  it('refuses other servers, other API paths, a climb out of attachments and svg data', () => {
    expect(safeImageSrc('https://attacker.example/p.png?d=secret')).toBeNull();
    expect(safeImageSrc(`${api}/auth/me`)).toBeNull();
    expect(safeImageSrc('/chat/attachments/../../auth/me')).toBeNull();
    expect(safeImageSrc('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(safeImageSrc('javascript:alert(1)')).toBeNull();
    expect(safeImageSrc(undefined)).toBeNull();
  });
});

describe('code citations', () => {
  it('become chips where they are written, keeping the space before them', () => {
    expect(
      answerMarkdown(
        message('assistant', 'It rejects expired tokens [c1], then logs in[c2].', [], [
          citation('c1'),
          citation('c2'),
        ]),
      ),
    ).toBe('It rejects expired tokens `⟦c1⟧`, then logs in `⟦c2⟧`.');
  });

  it('are dropped when the message has no such citation, and left alone in code', () => {
    expect(
      answerMarkdown(
        message('assistant', 'See [c3].\n\n```py\nx = a[c1]\n```', [], [citation('c1')]),
      ),
    ).toBe('See.\n\n```py\nx = a[c1]\n```');
  });

  it('link to their lines on GitHub at the cited commit', () => {
    expect(githubLineUrl('acme/api', citation('c1'))).toBe(
      `https://github.com/acme/api/blob/${'a'.repeat(40)}/app/auth/service.py#L42-L58`,
    );
    expect(githubLineUrl('acme/api', { ...citation('c1', 7, 7), path: 'docs/a b.md' })).toBe(
      `https://github.com/acme/api/blob/${'a'.repeat(40)}/docs/a%20b.md#L7`,
    );
  });

  it('link a whole file on GitHub at a commit', () => {
    expect(githubFileUrl('acme/api', 'abc', 'docs/a b.md')).toBe(
      'https://github.com/acme/api/blob/abc/docs/a%20b.md',
    );
  });

  it('label one line or a range', () => {
    expect(lineRange(citation('c1', 7, 7))).toBe('7');
    expect(lineRange(citation('c1'))).toBe('42–58');
  });
});

describe('parseServerSent', () => {
  it('reads complete events and keeps a partial one for the next chunk', () => {
    const first = parseServerSent('event: started\ndata: {}\n\nevent: thinking\ndata: {"text":"Lo');
    expect(first.events).toEqual([{ event: 'started', data: {} }]);

    const second = parseServerSent(
      `${first.rest}oking"}\r\n\r\nevent: answer\ndata: {"text":"Hi"}\n\n`,
    );
    expect(second.events).toEqual([
      { event: 'thinking', data: { text: 'Looking' } },
      { event: 'answer', data: { text: 'Hi' } },
    ]);
    expect(second.rest).toBe('');
  });

  it('reads a lookup as a status event', () => {
    expect(parseServerSent('event: status\ndata: {"text":"Reading SignupForm"}\n\n').events)
      .toEqual([
        { event: 'status', data: { text: 'Reading SignupForm' } },
      ]);
  });

  it('skips an event whose data is not JSON', () => {
    expect(parseServerSent('event: answer\ndata: {oops\n\n').events).toEqual([]);
  });
});

describe('draftMarkdown', () => {
  it('leaves references and code citations out until the answer is checked', () => {
    expect(draftMarkdown('login [n4] rejects expired tokens [s3:42-58], see [s1:7].')).toBe(
      'login rejects expired tokens, see.',
    );
  });

  it('hides header lines a model wrote after the answer', () => {
    expect(draftMarkdown('It lives in api.\n\nRELATIONS: none')).toBe('It lives in api.\n\n');
  });

  it("hides the line a flow's steps start after", () => {
    expect(draftMarkdown('It flows.\n\n**Steps:**\n1. [n1] starts')).toBe(
      'It flows.\n\n\n1. starts',
    );
  });

  it('hides the follow-ups and a question back until the answer is checked', () => {
    expect(draftMarkdown('It works.\n\nFOLLOW_UPS:\n- And then?')).toBe('It works.\n\n');
    expect(draftMarkdown('Two match.\n\nASK: Which?\n- A\n- B')).toBe('Two match.\n\n');
  });

  it('hides a reference still being written at the end', () => {
    expect(draftMarkdown('It checks the user [s3:4')).toBe('It checks the user');
    expect(draftMarkdown('login [n')).toBe('login');
    expect(draftMarkdown('a list [')).toBe('a list');
    expect(draftMarkdown('mirroring it [ s3:1-21 ].')).toBe('mirroring it.');
    expect(draftMarkdown('two hosts【s1:7-13】【s1:14-18】. More【s2:')).toBe('two hosts. More');
  });
});

describe('answerBlocks', () => {
  it('cuts callouts out of the prose, without their quote marks', () => {
    expect(answerBlocks('Intro.\n\n> [!WARNING]\n> It skips `⟦n1⟧`.\n> Twice.\n\nAfter.')).toEqual([
      { type: 'markdown', text: 'Intro.' },
      { type: 'callout', kind: 'warning', text: 'It skips `⟦n1⟧`.\nTwice.' },
      { type: 'markdown', text: 'After.' },
    ]);
  });

  it('leaves plain quotes, unknown kinds and quotes inside code as Markdown', () => {
    const text = '> just a quote\n\n> [!DANGER]\n> no\n\n```\n> [!TIP]\n```';

    expect(answerBlocks(text)).toEqual([{ type: 'markdown', text }]);
  });

  const cited = (text: string) => {
    return answerBlocks(
      answerMarkdown(message('assistant', text, [], [citation('c1'), citation('c2', 70, 75)])),
    );
  };

  it('shows cited code after the paragraph citing it, in order, without the reference', () => {
    expect(cited('It rejects tokens [c1], then logs in [c2].\n\nAfter.')).toEqual([
      { type: 'markdown', text: 'It rejects tokens, then logs in.' },
      { type: 'code', ref: 'c1' },
      { type: 'code', ref: 'c2' },
      { type: 'markdown', text: 'After.' },
    ]);
  });

  it('shows code after the list item citing it, with its nested items, keeping the numbering', () => {
    expect(cited('1. Checks [c1].\n   - nested\n2. Logs in.')).toEqual([
      { type: 'markdown', text: '1. Checks.\n   - nested' },
      { type: 'code', ref: 'c1' },
      { type: 'markdown', text: '2. Logs in.' },
    ]);
  });

  it('shows code once, where it is first cited', () => {
    expect(cited('Checks [c1].\n\nAgain [c1].')).toEqual([
      { type: 'markdown', text: 'Checks.' },
      { type: 'code', ref: 'c1' },
      { type: 'markdown', text: 'Again.' },
    ]);
  });

  it('shows code cited in a callout after the callout', () => {
    expect(cited('> [!NOTE]\n> Careful [c1].\n\nAfter.')).toEqual([
      { type: 'callout', kind: 'note', text: 'Careful.' },
      { type: 'code', ref: 'c1' },
      { type: 'markdown', text: 'After.' },
    ]);
  });

  it('leaves code chips inside fenced code alone', () => {
    const text = '```\n`⟦c1⟧`\n```';

    expect(answerBlocks(text)).toEqual([{ type: 'markdown', text }]);
  });
});

describe('ticket moves', () => {
  const moves = (
    status: TicketMoves['status'],
    ...states: TicketMoves['items'][number]['state'][]
  ): TicketMoves => {
    return {
      id: 'm',
      status,
      expires_at: '',
      items: states.map((state, index) => {
        return {
          item_id: `i${index}`,
          key: `DEV-${index}`,
          title: '',
          href: '',
          from: 'To do',
          to: 'Done',
          state,
          error: null,
        };
      }),
    };
  };

  it.each([
    [moves('pending', 'pending', 'pending'), 'Move 2 tickets?'],
    [moves('applying', 'moved', 'pending'), 'Moving 2 tickets'],
    [moves('applied', 'moved'), 'Moved 1 ticket'],
    [moves('applied', 'moved', 'failed', 'left_out'), 'Moved 1 of 2 tickets'],
    [moves('applied', 'failed'), "The ticket didn't move"],
    [moves('applied', 'failed', 'failed'), 'No tickets moved'],
    [moves('applied', 'undone', 'undone'), 'Moved 2 tickets back'],
  ])('says how the moves went', (given, title) => {
    expect(movesTitle(given)).toBe(title);
  });

  it('retries what failed or was never reached, once the run is over', () => {
    const ids = (given: TicketMoves) => {
      return retryableMoves(given).map((item) => {
        return item.item_id;
      });
    };
    expect(ids(moves('applied', 'moved', 'failed', 'left_out', 'pending'))).toEqual(['i1', 'i3']);
    expect(ids(moves('pending', 'pending'))).toEqual([]);
  });

  it('knows when an answer changed the board', () => {
    expect(changedTickets({ proposals: [], moves: moves('applied', 'moved') })).toBe(true);
    expect(changedTickets({ proposals: [], moves: moves('pending', 'pending') })).toBe(false);
    // a backend from before moves
    expect(changedTickets({ proposals: [] })).toBe(false);
  });
});
