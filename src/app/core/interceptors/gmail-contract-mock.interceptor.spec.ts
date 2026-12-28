import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiConfigService } from '../services/configuration.service';
import { gmailContractMockInterceptor } from './gmail-contract-mock.interceptor';

describe('gmailContractMockInterceptor (dev mock)', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let apiConfig: ApiConfigService;

  const set = (knobs: object) => localStorage.setItem('gmailMock', JSON.stringify(knobs));
  const statusUrl = () => apiConfig.getAuthUrl(apiConfig.internal.auth.gmailStatus);

  beforeEach(() => {
    localStorage.removeItem('gmailMock');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([gmailContractMockInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    apiConfig = TestBed.inject(ApiConfigService);
  });

  afterEach(() => {
    backend.verify();
    localStorage.removeItem('gmailMock');
  });

  it('defaults to a healthy connection with no authUrl', () => {
    let body: any;
    http.get(statusUrl()).subscribe(b => (body = b));
    expect(body).toEqual({ status: 'connected', gmailEmail: 'mock.user@gmail.com', authUrl: null });
  });

  for (const status of ['missing', 'mismatched', 'expired'] as const) {
    it(`${status}: sets authUrl to a same-tab consent redirect carrying the scripted outcome`, () => {
      set({ status, gmailEmail: status === 'missing' ? 'ignored@gmail.com' : 'stored@gmail.com', consent: 'declined' });
      let body: any;
      http.get(statusUrl()).subscribe(b => (body = b));
      expect(body.status).toBe(status);
      expect(body.gmailEmail).toBe(status === 'missing' ? null : 'stored@gmail.com');
      expect(body.authUrl).toBe(`${window.location.origin}/activity?gmail=declined&gmailMock=declined`);
    });
  }

  it('answers the next GET /pending-actions with 409 GMAIL_RECONNECT_REQUIRED, once', () => {
    set({ conflictNext: true });
    const url = apiConfig.buildInternalUrl(apiConfig.internal.pendingActions.path);
    let error: any;
    http.get(url).subscribe({ error: e => (error = e) });
    expect(error.status).toBe(409);
    expect(error.error.code).toBe('GMAIL_RECONNECT_REQUIRED');

    http.get(url).subscribe();
    backend.expectOne(url).flush([]);
  });

  it('DELETE /gmail/disconnect flips the mock to "missing"', () => {
    set({ status: 'connected' });
    http.delete(apiConfig.getAuthUrl(apiConfig.internal.auth.gmailDisconnect)).subscribe();
    let body: any;
    http.get(statusUrl()).subscribe(b => (body = b));
    expect(body.status).toBe('missing');
  });

  it('passes everything else through to the real backend', () => {
    http.get(apiConfig.getJobSearchUrl(apiConfig.internal.jobSearch.getApplications)).subscribe();
    backend.expectOne(apiConfig.getJobSearchUrl(apiConfig.internal.jobSearch.getApplications)).flush([]);
  });
});
