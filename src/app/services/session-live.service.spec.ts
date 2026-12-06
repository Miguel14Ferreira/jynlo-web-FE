import { TestBed } from '@angular/core/testing';
import { SessionLiveService } from './session-live.service';

class FakeSocket {
  static last: FakeSocket;
  sent: string[] = [];
  onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: () => void; onerror?: () => void;
  constructor(public url: string) { FakeSocket.last = this; }
  send(data: string) { this.sent.push(data); }
  close() { this.onclose?.(); }
}

describe('SessionLiveService', () => {
  const original = (window as any).WebSocket;
  afterEach(() => { (window as any).WebSocket = original; });

  it('watches a game with the invitation token and emits when the roster changes', () => {
    (window as any).WebSocket = FakeSocket;
    const live = TestBed.inject(SessionLiveService);
    let changes = 0;
    const sub = live.watch(42, 'link-token').subscribe(() => changes++);
    const socket = FakeSocket.last;
    expect(socket.url).toMatch(/\/ws\/sessions$/);
    socket.onopen?.();
    expect(JSON.parse(socket.sent[0])).toEqual({ type: 'WATCH', sessionId: 42, guestToken: 'link-token' });
    socket.onmessage?.({ data: '{"type":"WATCHING","sessionId":42}' });
    expect(changes).toBe(0);
    socket.onmessage?.({ data: '{"type":"SESSION_CHANGED","sessionId":7}' });
    socket.onmessage?.({ data: '{"type":"SESSION_CHANGED","sessionId":42}' });
    expect(changes).toBe(1);
    sub.unsubscribe();
  });
});
