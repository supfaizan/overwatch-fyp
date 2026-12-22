import { useSession } from '@/shared/session/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RealtimeClient } from './client';

const READY = { type: 'ready', protocol: 1, user_id: 'u1', heartbeat_ms: 25_000 };

/** A socket that opens when told to and remembers what was sent. */
class FakeSocket {
  static OPEN = 1;
  static opened: FakeSocket[] = [];
  readyState = FakeSocket.OPEN;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  onclose: ((closed: { code: number }) => void) | null = null;
  send = vi.fn();
  close = vi.fn();

  constructor() {
    FakeSocket.opened.push(this);
  }

  receive(frame: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
}

const listener = () => {
  return { onEvent: vi.fn(), onResync: vi.fn() };
};

describe('RealtimeClient', () => {
  let browser: EventTarget;
  const network = { onLine: true };
  const goes = (state: 'online' | 'offline') => {
    network.onLine = state === 'online';
    browser.dispatchEvent(new Event(state));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.opened = [];
    network.onLine = true;
    browser = new EventTarget();
    vi.stubGlobal('window', browser);
    vi.stubGlobal('document', new EventTarget());
    vi.stubGlobal('navigator', network);
    vi.stubGlobal('WebSocket', FakeSocket);
    useSession.setState({ token: 'token' });
  });
  afterEach(() => {
    useSession.setState({ token: null });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const connected = () => {
    const client = new RealtimeClient();
    client.subscribe('decision:d1', listener());
    FakeSocket.opened[0].receive(READY);
    return client;
  };

  it('is open again once back online, when the socket outlived the drop', () => {
    const client = connected();
    expect(client.getStatus()).toBe('open');

    goes('offline');
    expect(client.getStatus()).toBe('offline');
    goes('online');

    expect(client.getStatus()).toBe('open');
    expect(FakeSocket.opened).toHaveLength(1);
  });

  it('connects again once back online, when the socket was lost', () => {
    const client = connected();

    goes('offline');
    FakeSocket.opened[0].onclose?.({ code: 1006 });
    expect(client.getStatus()).toBe('offline');
    goes('online');

    expect(FakeSocket.opened).toHaveLength(2);
    FakeSocket.opened[1].receive(READY);
    expect(client.getStatus()).toBe('open');
  });
});
