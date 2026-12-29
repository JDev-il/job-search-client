import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GmailConnectionService } from '../../shared/services/gmail-connection.service';
import { RoutingService } from '../../shared/services/routing.service';
import { AuthService } from '../services/auth.service';
import { ApiConfigService } from '../services/configuration.service';
import { authErrorInterceptor } from './auth.interceptor';
import { gmailReconnectInterceptor } from './gmail-reconnect.interceptor';

describe('gmailReconnectInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let apiConfig: ApiConfigService;
  let handleSpy: jasmine.Spy;
  let logoutSpy: jasmine.Spy;
  let toLoginSpy: jasmine.Spy;

  beforeEach(() => {
    handleSpy = jasmine.createSpy('handleReconnectRequired');
    logoutSpy = jasmine.createSpy('logout');
    toLoginSpy = jasmine.createSpy('toLogin');
    TestBed.configureTestingModule({
      providers: [
        // Same order and neighbours as app.config.ts
        provideHttpClient(withInterceptors([authErrorInterceptor, gmailReconnectInterceptor])),
        provideHttpClientTesting(),
        { provide: GmailConnectionService, useValue: { handleReconnectRequired: handleSpy } },
        { provide: AuthService, useValue: { logout: logoutSpy, getToken: () => null } },
        { provide: RoutingService, useValue: { toLogin: toLoginSpy } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    apiConfig = TestBed.inject(ApiConfigService);
  });

  afterEach(() => backend.verify());

  const backfillUrl = () => apiConfig.getAuthUrl('/gmail/backfill');

  it('on 409 GMAIL_RECONNECT_REQUIRED: re-checks status, still errors to the caller, never logs out', () => {
    let error: any;
    http.post(backfillUrl(), {}).subscribe({ error: e => (error = e) });
    backend.expectOne(backfillUrl()).flush({ code: 'GMAIL_RECONNECT_REQUIRED' }, { status: 409, statusText: 'Conflict' });
    expect(handleSpy).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(409);
    expect(logoutSpy).not.toHaveBeenCalled();
    expect(toLoginSpy).not.toHaveBeenCalled();
  });

  it('ignores a 409 with another code', () => {
    http.post(backfillUrl(), {}).subscribe({ error: () => { } });
    backend.expectOne(backfillUrl()).flush({ code: 'SOMETHING_ELSE' }, { status: 409, statusText: 'Conflict' });
    expect(handleSpy).not.toHaveBeenCalled();
  });

  it('ignores a 409 without a body', () => {
    http.post(backfillUrl(), {}).subscribe({ error: () => { } });
    backend.expectOne(backfillUrl()).flush(null, { status: 409, statusText: 'Conflict' });
    expect(handleSpy).not.toHaveBeenCalled();
  });

  it('ignores other errors', () => {
    http.post(backfillUrl(), {}).subscribe({ error: () => { } });
    backend.expectOne(backfillUrl()).flush({ code: 'GMAIL_RECONNECT_REQUIRED' }, { status: 500, statusText: 'Boom' });
    expect(handleSpy).not.toHaveBeenCalled();
  });

  it('never re-enters for the status request itself', () => {
    const statusUrl = apiConfig.getAuthUrl(apiConfig.internal.auth.gmailStatus);
    http.get(statusUrl).subscribe({ error: () => { } });
    backend.expectOne(statusUrl).flush({ code: 'GMAIL_RECONNECT_REQUIRED' }, { status: 409, statusText: 'Conflict' });
    expect(handleSpy).not.toHaveBeenCalled();
  });

  it('a 401 still logs out (session expiry is untouched)', () => {
    http.get(backfillUrl()).subscribe({ error: () => { } });
    backend.expectOne(backfillUrl()).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(logoutSpy).toHaveBeenCalled();
    expect(handleSpy).not.toHaveBeenCalled();
  });
});
