import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { GMAIL_RECONNECT_CODE } from '../../shared/constants/aliases';
import { GmailConnectResult, GmailStatus, GmailStatusResponse } from '../models/gmail.interface';
import { ApiConfigService } from '../services/configuration.service';

/**
 * DEV ONLY: stands in for the backend's Gmail contract until it ships.
 * Registered only when `environment.gmailContractMock` is true (see
 * app.config.ts). Everything it doesn't fake goes to the real backend.
 *
 * Control it from the browser console, then reload:
 *
 *   localStorage.gmailMock = JSON.stringify({
 *     status: 'missing',            // connected | missing | mismatched | expired
 *     gmailEmail: null,             // stored mailbox for mismatched / expired
 *     consent: 'declined',          // what the fake Google screen returns:
 *                                   //   connected | declined | mismatch | failed
 *     conflictNext: false           // true: the next GET /pending-actions answers
 *                                   //   409 GMAIL_RECONNECT_REQUIRED (once)
 *   })
 *
 * Faked: GET /auth/gmail/status, DELETE /auth/gmail/disconnect,
 * POST /auth/gmail/consent. The fake "consent screen" is a real same-tab
 * redirect to /activity?gmail=<consent>&gmailMock=<consent>; on return the
 * mock applies the outcome (connected -> status connected, mismatch ->
 * mismatched) so the following status check reflects it. The `gmailMock`
 * param is the mock's own and is removed once applied.
 */
interface MockState {
  status: GmailStatus;
  gmailEmail: string | null;
  consent: GmailConnectResult;
  conflictNext: boolean;
}

const STORAGE_KEY = 'gmailMock';
const MOCK_MAILBOX = 'mock.user@gmail.com';
const WRONG_MAILBOX = 'someone.else@gmail.com';
let returnApplied = false;

function load(): MockState {
  const defaults: MockState = { status: 'connected', gmailEmail: MOCK_MAILBOX, consent: 'connected', conflictNext: false };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}

function save(state: MockState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** First request after coming back from the fake consent screen. */
function applyReturn(state: MockState): MockState {
  if (returnApplied) {
    return state;
  }
  returnApplied = true;
  const url = new URL(window.location.href);
  const outcome = url.searchParams.get('gmailMock');
  // Used once: left in the URL, a reload would replay it and undo a later disconnect.
  if (outcome !== null) {
    url.searchParams.delete('gmailMock');
    window.history.replaceState(window.history.state, '', url);
  }
  if (outcome === 'connected') {
    state = { ...state, status: 'connected', gmailEmail: state.gmailEmail ?? MOCK_MAILBOX };
  } else if (outcome === 'mismatch') {
    state = { ...state, status: 'mismatched', gmailEmail: WRONG_MAILBOX };
  } else {
    return state;
  }
  save(state);
  return state;
}

function ok<T>(body: T, status = 200): Observable<HttpResponse<T>> {
  return of(new HttpResponse<T>({ status, body }));
}

export const gmailContractMockInterceptor: HttpInterceptorFn = (req, next) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return next(req);
  }
  const api = inject(ApiConfigService);
  const auth = (endpoint: string) => api.getAuthUrl(endpoint);
  const isAuthCall = (method: string, endpoint: string) =>
    req.method === method && req.url === auth(endpoint);

  if (isAuthCall('GET', api.internal.auth.gmailStatus)) {
    const state = applyReturn(load());
    const body: GmailStatusResponse = {
      status: state.status,
      gmailEmail: state.status === 'missing' ? null : state.gmailEmail,
      authUrl: state.status === 'connected'
        ? null
        : `${window.location.origin}/activity?gmail=${state.consent}&gmailMock=${state.consent}`
    };
    return ok(body);
  }

  if (isAuthCall('DELETE', api.internal.auth.gmailDisconnect)) {
    save({ ...load(), status: 'missing', gmailEmail: null });
    return ok<void>(undefined as void, 204);
  }

  if (isAuthCall('POST', api.internal.auth.gmailConsent)) {
    return ok({ gmailConsent: !!(req.body as { accepted?: boolean } | null)?.accepted });
  }

  if (req.method === 'GET' && req.url === api.buildInternalUrl(api.internal.pendingActions.path)) {
    const state = load();
    if (state.conflictNext) {
      save({ ...state, conflictNext: false });
      return throwError(() => new HttpErrorResponse({
        status: 409,
        url: req.url,
        error: { code: GMAIL_RECONNECT_CODE, message: 'Gmail reconnect required (mock)' }
      }));
    }
  }

  return next(req);
};
