import { DataService } from '../../services/data.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { GmailGateOutcome, GmailStatus, GmailStatusResponse } from '../../../core/models/gmail.interface';
import { AuthService } from '../../../core/services/auth.service';
import { ApiConfigService } from '../../../core/services/configuration.service';
import { GmailGuardService } from '../../../core/services/gmail-guard.service';
import { CONSENT_DECLINED_KEY, GMAIL_GUARD_KEY } from '../../constants/aliases';
import { GmailConnectionService } from '../../services/gmail-connection.service';
import { StateService } from '../../services/state.service';
import { WindowService } from '../../services/window.service';

const GOOGLE_URL = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&state=y';

describe('GmailConnectionService', () => {
  let http: HttpTestingController;
  let apiConfig: ApiConfigService;
  let windowStub: { redirect: jasmine.Spy; search: jasmine.Spy; origin: jasmine.Spy };
  let routerStub: { navigate: jasmine.Spy };
  let search = '';

  const statusUrl = () => apiConfig.getAuthUrl(apiConfig.internal.auth.gmailStatus);
  const service = () => TestBed.inject(GmailConnectionService);
  const guard = () => TestBed.inject(GmailGuardService);
  const state = () => TestBed.inject(StateService);

  function status(status: GmailStatus, gmailEmail: string | null = null, authUrl: string | null = null): GmailStatusResponse {
    return { status, gmailEmail, authUrl };
  }

  /** Runs one gate pass (what the Activity Table does) against a status response. */
  function gate(res: GmailStatusResponse | { error: number }): GmailGateOutcome {
    let outcome!: GmailGateOutcome;
    service().gateActivity().subscribe(o => (outcome = o));
    const req = http.expectOne(statusUrl());
    if ('error' in res) {
      req.flush({}, { status: res.error, statusText: 'err' });
    } else {
      req.flush(res);
    }
    return outcome;
  }

  /** A brand-new TestBed = a full page load: services are rebuilt, sessionStorage survives. */
  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WindowService, useValue: windowStub },
        { provide: Router, useValue: routerStub },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    apiConfig = TestBed.inject(ApiConfigService);
  }

  function reloadPage(nextSearch: string): void {
    http.verify();
    TestBed.resetTestingModule();
    search = nextSearch;
    configure();
  }

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    localStorage.setItem('authToken', 'jwt');
    search = '';
    windowStub = {
      redirect: jasmine.createSpy('redirect'),
      search: jasmine.createSpy('search').and.callFake(() => search),
      origin: jasmine.createSpy('origin').and.returnValue('http://localhost:4200'),
    };
    routerStub = { navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
    configure();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  describe('status check (GET /auth/gmail/status)', () => {
    it('sends the bearer token and keeps the mailbox only while connected', () => {
      service().checkStatus().subscribe();
      const req = http.expectOne(statusUrl());
      expect(req.request.headers.get('authorization')).toBe('Bearer jwt');
      req.flush(status('connected', 'me@gmail.com'));
      expect(state()._gmailEmail()).toBe('me@gmail.com');
      expect(state()._gmailConsent()).toBeTrue();
    });

    for (const s of ['mismatched', 'expired'] as const) {
      it(`does not treat a stored mailbox as connected when "${s}"`, () => {
        service().checkStatus().subscribe();
        http.expectOne(statusUrl()).flush(status(s, 'old@gmail.com', GOOGLE_URL));
        expect(state()._gmailEmail()).toBeNull();
        expect(service().status()?.gmailEmail).toBe('old@gmail.com');
      });
    }

    it('shares one request between concurrent callers, then asks again next time', () => {
      service().checkStatus().subscribe();
      service().checkStatus().subscribe();
      http.expectOne(statusUrl()).flush(status('connected', 'me@gmail.com'));
      service().checkStatus().subscribe();
      http.expectOne(statusUrl()).flush(status('connected', 'me@gmail.com'));
    });

    it('treats a failed request or an unknown body as "unknown", not as a status', () => {
      spyOn(console, 'error');
      const results: unknown[] = [];
      service().checkStatus().subscribe(r => results.push(r));
      http.expectOne(statusUrl()).flush({}, { status: 500, statusText: 'err' });
      service().checkStatus().subscribe(r => results.push(r));
      http.expectOne(statusUrl()).flush({ gmailEmail: 'old-contract@gmail.com' });
      expect(results).toEqual([null, null]);
    });

    it('never hands one session the reply meant for another', () => {
      const results: unknown[] = [];
      service().checkStatus().subscribe(r => results.push(r));
      const first = http.expectOne(statusUrl());

      localStorage.setItem('authToken', 'another-session');
      service().checkStatus().subscribe(r => results.push(r));
      const second = http.expectOne(statusUrl());

      first.flush(status('connected', 'a@gmail.com'));
      second.flush(status('connected', 'b@gmail.com'));
      expect(results).toEqual([null, status('connected', 'b@gmail.com')]);
    });

    it('does not let an earlier reply undo a disconnect', () => {
      let result: unknown = 'unset';
      service().checkStatus().subscribe(r => (result = r));
      const earlier = http.expectOne(statusUrl());

      service().markDisconnected();
      earlier.flush(status('connected', 'a@gmail.com'));

      expect(result).toBeNull();
      expect(service().status()?.status).toBe('missing');
    });

    it('forgets the mailbox on logout', () => {
      service().checkStatus().subscribe();
      http.expectOne(statusUrl()).flush(status('connected', 'a@gmail.com'));

      TestBed.inject(AuthService).logout();

      expect(service().status()).toBeNull();
      expect(TestBed.inject(StateService)._gmailEmail()).toBeNull();
    });

    it('shows the notice as soon as consent is declined', () => {
      service().checkStatus().subscribe();
      http.expectOne(statusUrl()).flush(status('missing', null));

      TestBed.inject(DataService).declineConsent();
      http.match(() => true); // DataService preloads its lists

      expect(service().notice()).toBe('missing');
    });

    it('ignores a status it does not know', () => {
      let result: unknown = 'unset';
      service().checkStatus().subscribe(r => (result = r));
      http.expectOne(statusUrl()).flush({ status: 'unknown', authUrl: 'https://accounts.google.com/x' });
      expect(result).toBeNull();
    });

    it('does not call the backend without a token', () => {
      localStorage.removeItem('authToken');
      let result: unknown = 'unset';
      service().checkStatus().subscribe(r => (result = r));
      http.expectNone(statusUrl());
      expect(result).toBeNull();
    });
  });

  describe('Activity Table gate, one case per status', () => {
    it('connected: renders, no redirect, no notice', () => {
      expect(gate(status('connected', 'me@gmail.com'))).toBe('ok');
      expect(windowStub.redirect).not.toHaveBeenCalled();
      expect(guard().notice()).toBeNull();
    });

    for (const s of ['mismatched', 'expired'] as const) {
      it(`${s}: navigates to authUrl in the same tab`, () => {
        expect(gate(status(s, 'old@gmail.com', GOOGLE_URL))).toBe('redirecting');
        expect(windowStub.redirect).toHaveBeenCalledOnceWith(GOOGLE_URL);
      });

      it(`${s}: loop guard set -> no redirect, notice instead`, () => {
        guard().setReason('declined');
        expect(gate(status(s, 'old@gmail.com', GOOGLE_URL))).toBe('blocked');
        expect(windowStub.redirect).not.toHaveBeenCalled();
        expect(guard().notice()).toBe(s);
      });

      it(`${s}: an unusable authUrl is not followed`, () => {
        spyOn(console, 'error');
        expect(gate(status(s, 'old@gmail.com', null))).toBe('blocked');
        expect(gate(status(s, 'old@gmail.com', 'javascript:alert(1)'))).toBe('blocked');
        expect(gate(status(s, 'old@gmail.com', 'https://evil.example/consent'))).toBe('blocked');
        expect(windowStub.redirect).not.toHaveBeenCalled();
      });
    }

    it('missing: never auto-redirects; offers the consent dialog once', () => {
      expect(gate(status('missing', null, GOOGLE_URL))).toBe('consent');
      expect(windowStub.redirect).not.toHaveBeenCalled();
      // second visit in the same page load: notice instead of nagging again
      expect(gate(status('missing', null, GOOGLE_URL))).toBe('blocked');
      expect(guard().notice()).toBe('missing');
    });

    it('missing + user declined ("Maybe later"): notice with Connect, no dialog, no redirect', () => {
      state()._gmailConsent.set(false);
      expect(gate(status('missing', null, GOOGLE_URL))).toBe('blocked');
      expect(guard().notice()).toBe('missing');
      expect(windowStub.redirect).not.toHaveBeenCalled();
    });

    it('missing + loop guard: notice, no dialog', () => {
      guard().setReason('failed');
      expect(gate(status('missing', null, GOOGLE_URL))).toBe('blocked');
      expect(guard().notice()).toBe('failed');
    });

    it('status request fails: render the table, no redirect, no notice', () => {
      spyOn(console, 'error');
      expect(gate({ error: 500 })).toBe('ok');
      expect(windowStub.redirect).not.toHaveBeenCalled();
      expect(guard().notice()).toBeNull();
    });
  });

  describe('?gmail=... results', () => {
    const results = [
      { result: 'declined', guarded: true },
      { result: 'mismatch', guarded: true },
      { result: 'failed', guarded: true },
      { result: 'connected', guarded: false },
    ] as const;

    for (const { result, guarded } of results) {
      it(`gmail=${result}: ${guarded ? 'sets the guard and a notice' : 'clears the guard'}, and strips the param`, () => {
        guard().setReason('declined');
        search = `?gmail=${result}`;
        expect(service().consumeResultFromUrl()).toBe(result);
        expect(guard().reason()).toBe(guarded ? result : null);
        expect(guard().notice()).toBe(guarded ? result : null);
        expect(sessionStorage.getItem(GMAIL_GUARD_KEY)).toBe(guarded ? result : null);
        expect(routerStub.navigate).toHaveBeenCalledOnceWith([], {
          queryParams: { gmail: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      });
    }

    it('does nothing without a gmail param', () => {
      search = '?other=1';
      expect(service().consumeResultFromUrl()).toBeNull();
      expect(routerStub.navigate).not.toHaveBeenCalled();
    });

    it('strips an unknown value but changes nothing', () => {
      search = '?gmail=banana';
      expect(service().consumeResultFromUrl()).toBeNull();
      expect(guard().reason()).toBeNull();
      expect(routerStub.navigate).toHaveBeenCalled();
    });

    it('can skip stripping (sign-in navigates away anyway)', () => {
      search = '?google_token=t&gmail=mismatch';
      service().consumeResultFromUrl({ strip: false });
      expect(guard().reason()).toBe('mismatch');
      expect(routerStub.navigate).not.toHaveBeenCalled();
    });

    it('declined/mismatch/failed set consent false in memory only (no welcome dialog on top of the notice)', () => {
      search = '?gmail=declined';
      service().consumeResultFromUrl();
      expect(state()._gmailConsent()).toBeFalse();
      expect(localStorage.getItem(CONSENT_DECLINED_KEY)).toBeNull();
    });

  });

  describe('loop guard', () => {
    for (const result of ['declined', 'mismatch', 'failed'] as const) {
      it(`after gmail=${result} the gate does not redirect again, even though status is mismatched`, () => {
        search = `?gmail=${result}`;
        expect(gate(status('mismatched', 'old@gmail.com', GOOGLE_URL))).toBe('blocked');
        expect(windowStub.redirect).not.toHaveBeenCalled();
      });
    }

    it('cancel at Google: round trip lands on ?gmail=declined and stays put', () => {
      // 1st load: expired -> off to Google
      expect(gate(status('expired', 'me@gmail.com', GOOGLE_URL))).toBe('redirecting');
      expect(windowStub.redirect).toHaveBeenCalledTimes(1);
      // user cancels; backend returns to /activity?gmail=declined (a full page load)
      reloadPage('?gmail=declined');
      expect(gate(status('expired', 'me@gmail.com', GOOGLE_URL))).toBe('blocked');
      expect(windowStub.redirect).toHaveBeenCalledTimes(1);
      // ...and a later reload without the param is still guarded (same browser session)
      reloadPage('');
      expect(gate(status('expired', 'me@gmail.com', GOOGLE_URL))).toBe('blocked');
      expect(windowStub.redirect).toHaveBeenCalledTimes(1);
    });

    it('is cleared on logout', () => {
      guard().setReason('mismatch');
      guard().setNotice('mismatch');
      TestBed.inject(AuthService).logout();
      expect(guard().reason()).toBeNull();
      expect(guard().notice()).toBeNull();
      expect(sessionStorage.getItem(GMAIL_GUARD_KEY)).toBeNull();
      // the next person to sign in on this tab is redirected normally again
      localStorage.setItem('authToken', 'jwt-next-user');
      expect(gate(status('mismatched', 'old@gmail.com', GOOGLE_URL))).toBe('redirecting');
    });

    it('is cleared by a successful connection (?gmail=connected)', () => {
      guard().setReason('declined');
      search = '?gmail=connected';
      expect(gate(status('connected', 'me@gmail.com'))).toBe('ok');
      expect(guard().reason()).toBeNull();
    });

    it('is cleared when status comes back connected', () => {
      guard().setReason('failed');
      service().checkStatus().subscribe();
      http.expectOne(statusUrl()).flush(status('connected', 'me@gmail.com'));
      expect(guard().reason()).toBeNull();
    });

    it('survives only for the browser session (sessionStorage), not localStorage', () => {
      guard().setReason('declined');
      expect(localStorage.getItem(GMAIL_GUARD_KEY)).toBeNull();
      expect(sessionStorage.getItem(GMAIL_GUARD_KEY)).toBe('declined');
    });
  });

  describe('connect() (user-initiated)', () => {
    it('redirects to authUrl even while the loop guard is set', () => {
      guard().setReason('declined');
      service().connect();
      http.expectOne(statusUrl()).flush(status('missing', null, GOOGLE_URL));
      expect(windowStub.redirect).toHaveBeenCalledOnceWith(GOOGLE_URL);
    });

    it('shows a "failed" notice when there is no usable authUrl', () => {
      spyOn(console, 'error');
      service().connect();
      http.expectOne(statusUrl()).flush(status('missing', null, null));
      expect(windowStub.redirect).not.toHaveBeenCalled();
      expect(guard().notice()).toBe('failed');
    });

    it('does nothing when already connected', () => {
      service().connect();
      http.expectOne(statusUrl()).flush(status('connected', 'me@gmail.com'));
      expect(windowStub.redirect).not.toHaveBeenCalled();
      expect(guard().notice()).toBeNull();
    });
  });

  describe('disconnect', () => {
    it('sets the guard and does not redirect', () => {
      state()._gmailEmail.set('me@gmail.com');
      service().markDisconnected();
      expect(guard().reason()).toBe('disconnected');
      expect(guard().notice()).toBeNull();
      expect(state()._gmailEmail()).toBeNull();
      expect(windowStub.redirect).not.toHaveBeenCalled();
      http.expectNone(statusUrl());
    });

    it('opening the table afterwards shows the notice instead of leaving for Google', () => {
      service().markDisconnected();
      expect(gate(status('missing', null, GOOGLE_URL))).toBe('blocked');
      expect(guard().notice()).toBe('disconnected');
      expect(windowStub.redirect).not.toHaveBeenCalled();
    });
  });

  describe('409 GMAIL_RECONNECT_REQUIRED', () => {
    it('re-checks status once for simultaneous 409s and redirects when expired', () => {
      service().handleReconnectRequired();
      service().handleReconnectRequired();
      http.expectOne(statusUrl()).flush(status('expired', 'me@gmail.com', GOOGLE_URL));
      expect(windowStub.redirect).toHaveBeenCalledOnceWith(GOOGLE_URL);
    });

    it('respects the loop guard', () => {
      guard().setReason('mismatch');
      service().handleReconnectRequired();
      http.expectOne(statusUrl()).flush(status('mismatched', 'x@gmail.com', GOOGLE_URL));
      expect(windowStub.redirect).not.toHaveBeenCalled();
      expect(guard().notice()).toBe('mismatch');
    });

    it('missing: a notice, never the consent dialog and never a redirect', () => {
      service().handleReconnectRequired();
      http.expectOne(statusUrl()).flush(status('missing', null, GOOGLE_URL));
      expect(windowStub.redirect).not.toHaveBeenCalled();
      expect(guard().notice()).toBe('missing');
    });

    it('can run again after the first re-check finished', () => {
      service().handleReconnectRequired();
      http.expectOne(statusUrl()).flush(status('connected', 'me@gmail.com'));
      service().handleReconnectRequired();
      http.expectOne(statusUrl()).flush(status('connected', 'me@gmail.com'));
    });
  });
});
