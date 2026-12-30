import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../environment/environment';
import { AuthenticationService } from './authethication.service';
import { WebPushService, WEB_PUSH_ACTIVE_KEY, bytesToUrlBase64, urlBase64ToBytes } from './web-push.service';

describe('WebPushService', () => {
  let service: WebPushService;
  let http: HttpTestingController;
  let loggedIn = true;
  const base = environment.apiUrl + '/api/notifications/me/web-push';
  const key = bytesToUrlBase64(new Uint8Array(65).fill(4).buffer);

  function fakePush(existing: any = null) {
    const created = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      options: { applicationServerKey: urlBase64ToBytes(key).buffer },
      getKey: (name: string) => new Uint8Array(name === 'auth' ? 16 : 65).fill(1).buffer,
      unsubscribe: jasmine.createSpy('unsubscribe').and.resolveTo(true)
    };
    const pushManager = {
      getSubscription: jasmine.createSpy('getSubscription').and.resolveTo(existing),
      subscribe: jasmine.createSpy('subscribe').and.resolveTo(created)
    };
    const registration = { pushManager };
    spyOnProperty(navigator, 'serviceWorker', 'get').and.returnValue({
      ready: Promise.resolve(registration), getRegistration: () => Promise.resolve(registration)
    } as any);
    return { pushManager, created };
  }

  beforeEach(() => {
    localStorage.removeItem('jynlo-web-push-sync');
    localStorage.removeItem(WEB_PUSH_ACTIVE_KEY);
    loggedIn = true;
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule],
      providers: [{ provide: AuthenticationService, useValue: { isLoggedIn: () => loggedIn, loggedInPerfilname: 'Ana' } }]
    });
    service = TestBed.inject(WebPushService);
    http = TestBed.inject(HttpTestingController);
    (window as any).PushManager ??= function () {};
  });

  afterEach(() => http.verify());

  it('converts keys both ways', () => {
    expect(bytesToUrlBase64(urlBase64ToBytes('AQID-_8').buffer as ArrayBuffer)).toBe('AQID-_8');
  });

  it('does nothing until notifications are allowed or while logged out', async () => {
    spyOnProperty(Notification, 'permission', 'get').and.returnValue('default');
    expect(await service.sync(true)).toBeFalse();
    loggedIn = false;
    expect(await service.sync(true)).toBeFalse();
    http.expectNone(base + '/config');
  });

  it('registers this browser for the account and stops the page pop-ups', async () => {
    spyOnProperty(Notification, 'permission', 'get').and.returnValue('granted');
    const { pushManager } = fakePush();
    const done = service.sync(true);
    http.expectOne(base + '/config').flush({ enabled: true, publicKey: key });
    await new Promise(resolve => setTimeout(resolve));
    const put = http.expectOne(base);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.endpoint).toBe('https://fcm.googleapis.com/fcm/send/abc');
    expect(put.request.body.auth.length).toBeGreaterThan(10);
    expect(pushManager.subscribe).toHaveBeenCalledWith(jasmine.objectContaining({ userVisibleOnly: true }));
    put.flush(null);
    expect(await done).toBeTrue();
    expect(localStorage.getItem(WEB_PUSH_ACTIVE_KEY)).toBe('1');
    // Same account within a day: no new request.
    expect(await service.sync()).toBeTrue();
  });

  it('stays off while the server has no keys yet', async () => {
    spyOnProperty(Notification, 'permission', 'get').and.returnValue('granted');
    fakePush();
    const done = service.sync(true);
    http.expectOne(base + '/config').flush({ enabled: false, publicKey: null });
    expect(await done).toBeFalse();
    expect(localStorage.getItem(WEB_PUSH_ACTIVE_KEY)).toBeNull();
  });

  it('on log out removes this browser from the account and unsubscribes', async () => {
    const existing = { endpoint: 'https://fcm.googleapis.com/fcm/send/old', unsubscribe: jasmine.createSpy('u').and.resolveTo(true) };
    fakePush(existing);
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(new Response(null, { status: 204 }));
    localStorage.setItem(WEB_PUSH_ACTIVE_KEY, '1');
    service.forget('tok');
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(fetchSpy).toHaveBeenCalledWith(base + '/remove', jasmine.objectContaining({ method: 'POST', keepalive: true }));
    const init = fetchSpy.calls.mostRecent().args[1] as RequestInit;
    expect((init.headers as any).Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body as string).endpoint).toBe('https://fcm.googleapis.com/fcm/send/old');
    expect(existing.unsubscribe).toHaveBeenCalled();
    expect(localStorage.getItem(WEB_PUSH_ACTIVE_KEY)).toBeNull();
  });

  it('says when the browser itself blocks alerts with the site closed (Brave)', async () => {
    spyOnProperty(Notification, 'permission', 'get').and.returnValue('granted');
    const { pushManager } = fakePush();
    pushManager.subscribe.and.rejectWith(new DOMException('Registration failed - push service error', 'AbortError'));
    const done = service.sync(true);
    http.expectOne(base + '/config').flush({ enabled: true, publicKey: key });
    expect(await done).toBeFalse();
    expect(await service.status()).toBe('browser-blocked');
  });
});
