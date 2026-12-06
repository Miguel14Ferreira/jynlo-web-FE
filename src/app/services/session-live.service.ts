import { Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';

/**
 * Live «who is going» for one game. The server only says «this game changed»; pages reload through
 * their normal HTTP calls. Works without an account (invitation link token) and with one.
 * Emits once more after every reconnect so nothing missed while offline stays stale.
 */
@Injectable({ providedIn: 'root' })
export class SessionLiveService {
  constructor(private zone: NgZone) {}

  watch(sessionId: number, guestToken?: string | null): Observable<void> {
    return new Observable<void>(subscriber => {
      if (typeof WebSocket === 'undefined' || !Number.isSafeInteger(sessionId) || sessionId <= 0) return () => {};
      let active = true, attempt = 0, socket: WebSocket | null = null, connectedOnce = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const url = environment.apiUrl.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:') + '/ws/sessions';
      const emit = () => this.zone.run(() => subscriber.next());
      const schedule = () => {
        if (!active || timer) return;
        const delay = Math.min(30000, 1000 * 2 ** Math.min(attempt++, 5));
        timer = setTimeout(() => { timer = null; connect(); }, delay);
      };
      const connect = () => {
        if (!active) return;
        let ws: WebSocket;
        try { ws = new WebSocket(url); } catch { schedule(); return; }
        socket = ws;
        ws.onopen = () => {
          let token: string | null = null;
          try { token = localStorage.getItem('t'); } catch { /* storage disabled */ }
          const watch: Record<string, unknown> = { type: 'WATCH', sessionId };
          if (guestToken) watch['guestToken'] = guestToken; else if (token) watch['token'] = token;
          try { ws.send(JSON.stringify(watch)); } catch { ws.close(); }
        };
        ws.onmessage = event => {
          let data: { type?: unknown; sessionId?: unknown };
          try { data = JSON.parse(String(event.data)); } catch { return; }
          if (data?.sessionId !== sessionId) return;
          if (data.type === 'WATCHING') { attempt = 0; if (connectedOnce) emit(); connectedOnce = true; }
          else if (data.type === 'SESSION_CHANGED') emit();
          else if (data.type === 'WATCH_REFUSED') { active = false; ws.close(); }
        };
        ws.onclose = () => { if (socket === ws) { socket = null; schedule(); } };
        ws.onerror = () => { try { ws.close(); } catch { /* closed */ } };
      };
      this.zone.runOutsideAngular(connect);
      return () => {
        active = false;
        if (timer) clearTimeout(timer);
        try { socket?.close(); } catch { /* closed */ }
        socket = null;
      };
    });
  }
}
