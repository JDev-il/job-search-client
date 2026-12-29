import { computed, inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, map, NEVER, Observable, of, shareReplay, take, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  GmailConnectResult,
  GmailGateOutcome,
  GmailGuardReason,
  GmailNoticeKind,
  GmailStatus,
  GmailStatusResponse
} from '../../core/models/gmail.interface';
import { AuthService } from '../../core/services/auth.service';
import { GmailApiService } from '../../core/services/gmail-api.service';
import { GmailGuardService } from '../../core/services/gmail-guard.service';
import { CONSENT_DECLINED_KEY, GMAIL_RESULT_PARAM } from '../constants/aliases';
import { StateService } from './state.service';
import { WindowService } from './window.service';

const RESULTS: readonly GmailConnectResult[] = ['connected', 'declined', 'mismatch', 'failed'];
const STATUSES: readonly GmailStatus[] = ['connected', 'missing', 'mismatched', 'expired'];
const GOOGLE_AUTH_HOST = 'accounts.google.com';

/**
 * Same-account Gmail rule: the connected mailbox must match the login email.
 * The backend decides the status and hands out the Google consent URL
 * (`authUrl`); the client only checks status, follows the redirect rules and
 * remembers (per browser session) when it must stop redirecting.
 *
 * Auto-redirect to Google happens only for "mismatched" and "expired", never
 * while the loop guard is set. For "missing" the user is asked (consent
 * dialog) or, if they declined, shown a notice with a Connect button.
 */
@Injectable({ providedIn: 'root' })
export class GmailConnectionService {
  private readonly api = inject(GmailApiService);
  private readonly auth = inject(AuthService);
  private readonly guard = inject(GmailGuardService);
  private readonly state = inject(StateService);
  private readonly windowService = inject(WindowService);
  private readonly router = inject(Router);

  private statusInFlight$: Observable<GmailStatusResponse | null> | null = null;
  private statusInFlightToken: string | null = null;
  private disconnects = 0;
  private reconnectPending = false;

  public readonly status = this.state._gmailStatus.asReadonly();
  public readonly notice = this.guard.notice;
  public readonly loginEmail = computed(() => this.state._usersResponse().email ?? null);

  /**
   * GET /auth/gmail/status. Concurrent callers share one request; every call
   * made after it finished asks the backend again. Emits null when the
   * request failed or the body is not a valid status: "unknown" must never
   * block the user or trigger a redirect.
   */
  public checkStatus(): Observable<GmailStatusResponse | null> {
    const token = this.auth.getToken();
    if (!token) {
      return of(null);
    }
    // Shared only within one session: a new login never picks up the previous user's request.
    if (!this.statusInFlight$ || this.statusInFlightToken !== token) {
      const disconnectsAtStart = this.disconnects;
      const request$: Observable<GmailStatusResponse | null> = this.api.getGmailStatusReq(token).pipe(
        take(1),
        // Drop a reply that outlived its session or a disconnect, and any status we don't know.
        map(res => this.auth.getToken() === token && this.disconnects === disconnectsAtStart
          && res && STATUSES.includes(res.status) ? res : null),
        tap(res => {
          if (res) this.applyStatus(res);
        }),
        catchError(err => {
          console.error('[gmail/status] failed', err);
          return of(null);
        }),
        finalize(() => {
          if (this.statusInFlight$ === request$) this.statusInFlight$ = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
      this.statusInFlightToken = token;
      this.statusInFlight$ = request$;
    }
    return this.statusInFlight$;
  }

  /**
   * Reads ?gmail=connected|declined|mismatch|failed, applies it (loop guard,
   * notice) and removes the param from the URL. Call it BEFORE checking the
   * status so a "declined" return can never be redirected straight back.
   */
  public consumeResultFromUrl(options: { strip?: boolean } = {}): GmailConnectResult | null {
    if (!this.auth.isBrowser) {
      return null;
    }
    const raw = new URLSearchParams(this.windowService.search()).get(GMAIL_RESULT_PARAM);
    if (raw === null) {
      return null;
    }
    if (options.strip ?? true) {
      void this.router.navigate([], {
        queryParams: { [GMAIL_RESULT_PARAM]: null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }
    const result = RESULTS.find(r => r === raw);
    if (!result) {
      return null;
    }
    this.applyResult(result);
    return result;
  }

  /** Activity Table: read the result, check status, apply the redirect rules. */
  public gateActivity(): Observable<GmailGateOutcome> {
    if (!this.auth.isBrowser) {
      // Server render: stay "pending", the same state the browser starts in, so hydration matches.
      return NEVER;
    }
    this.consumeResultFromUrl();
    return this.checkStatus().pipe(map(res => this.enforce(res, { allowConsentPrompt: true })));
  }

  /**
   * The redirect rules:
   *  - connected: nothing to do.
   *  - mismatched / expired: go to Google, unless the loop guard is set.
   *  - missing: offer the consent dialog once, or, if the user declined or
   *    the guard is set, show the notice with a Connect button.
   *  - unknown (null): do nothing.
   */
  public enforce(res: GmailStatusResponse | null, options: { allowConsentPrompt: boolean }): GmailGateOutcome {
    if (!res || res.status === 'connected') {
      return 'ok';
    }
    const reason = this.guard.reason();
    const kind = this.noticeKind(reason, res.status);

    if (res.status === 'missing') {
      const declined = this.state._gmailConsent() === false;
      if (!reason && !declined && options.allowConsentPrompt && !this.guard.consentPrompted) {
        this.guard.markConsentPrompted();
        return 'consent';
      }
      this.guard.setNotice(kind);
      return 'blocked';
    }

    if (!reason && this.redirectTo(res.authUrl)) {
      return 'redirecting';
    }
    this.guard.setNotice(kind);
    return 'blocked';
  }

  /** User-initiated connect/reconnect (Account page, notice, consent dialog). Ignores the loop guard. */
  public connect(): void {
    this.checkStatus().pipe(take(1)).subscribe(res => {
      if (res?.status === 'connected') {
        return;
      }
      if (!this.redirectTo(res?.authUrl ?? null)) {
        this.guard.setNotice('failed');
      }
    });
  }

  /** The user disconnected on purpose: don't bounce them back to Google. */
  public markDisconnected(): void {
    // A status request sent before this must neither apply nor be shared any more.
    this.disconnects++;
    this.statusInFlight$ = null;
    this.state._gmailStatus.set({ status: 'missing', gmailEmail: null, authUrl: null });
    this.state._gmailEmail.set(null);
    this.guard.setReason('disconnected');
    this.guard.clearNotice();
  }

  /** 409 GMAIL_RECONNECT_REQUIRED: not a session expiry. Re-check and follow the rules. */
  public handleReconnectRequired(): void {
    if (this.reconnectPending) {
      return;
    }
    this.reconnectPending = true;
    this.checkStatus().pipe(
      take(1),
      finalize(() => (this.reconnectPending = false))
    ).subscribe(res => this.enforce(res, { allowConsentPrompt: false }));
  }

  public dismissNotice(): void {
    this.guard.clearNotice();
  }

  private applyStatus(res: GmailStatusResponse): void {
    this.state._gmailStatus.set(res);
    if (res.status === 'connected') {
      this.state._gmailEmail.set(res.gmailEmail);
      this.state._gmailConsent.set(true);
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(CONSENT_DECLINED_KEY);
      }
      this.guard.clearAll();
    } else {
      this.state._gmailEmail.set(null);
    }
  }

  private applyResult(result: GmailConnectResult): void {
    if (result === 'connected') {
      this.guard.clearAll();
      return;
    }
    this.guard.setReason(result);
    this.guard.setNotice(result);
    // In memory only: keeps the welcome dialog from stacking on the notice.
    this.state._gmailConsent.set(false);
  }

  private noticeKind(reason: GmailGuardReason | null, status: GmailStatus): GmailNoticeKind {
    if (reason === 'mismatch' || reason === 'failed') {
      return reason;
    }
    if (status === 'mismatched' || status === 'expired') {
      return status;
    }
    return reason ?? 'missing';
  }

  private redirectTo(authUrl: string | null): boolean {
    if (!authUrl || !this.isAllowedAuthUrl(authUrl)) {
      console.error('[gmail] no usable consent URL; not redirecting');
      return false;
    }
    this.windowService.redirect(authUrl);
    return true;
  }

  private isAllowedAuthUrl(raw: string): boolean {
    try {
      const url = new URL(raw);
      if (url.protocol === 'https:' && url.hostname === GOOGLE_AUTH_HOST) {
        return true;
      }
      return environment.gmailContractMock && url.origin === this.windowService.origin();
    } catch {
      return false;
    }
  }
}
