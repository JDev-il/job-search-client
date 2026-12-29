import { Injectable, signal } from '@angular/core';
import { GMAIL_GUARD_KEY } from '../../shared/constants/aliases';
import { GmailGuardReason, GmailNoticeKind } from '../models/gmail.interface';

const GUARD_REASONS: readonly GmailGuardReason[] = ['declined', 'mismatch', 'failed', 'disconnected'];

/**
 * Everything about the Gmail connection flow that must disappear on logout:
 * the loop guard (sessionStorage, so it survives the same-tab round trip to
 * Google but not a new browser session) and the visible notice.
 *
 * Deliberately dependency-free so AuthService can clear it without a cycle.
 */
@Injectable({ providedIn: 'root' })
export class GmailGuardService {
  private readonly _reason = signal<GmailGuardReason | null>(null);
  private readonly _notice = signal<GmailNoticeKind | null>(null);
  private _consentPrompted = false;

  /** Set while automatic redirects to Google are paused. */
  public readonly reason = this._reason.asReadonly();
  public readonly notice = this._notice.asReadonly();

  constructor() {
    this._reason.set(this.read());
  }

  public setReason(reason: GmailGuardReason): void {
    this.storage?.setItem(GMAIL_GUARD_KEY, reason);
    this._reason.set(reason);
  }

  public clearReason(): void {
    this.storage?.removeItem(GMAIL_GUARD_KEY);
    this._reason.set(null);
  }

  public setNotice(kind: GmailNoticeKind): void {
    this._notice.set(kind);
  }

  public clearNotice(): void {
    this._notice.set(null);
  }

  /** True once the consent dialog was offered for "missing" during this page load / login. */
  public get consentPrompted(): boolean {
    return this._consentPrompted;
  }

  public markConsentPrompted(): void {
    this._consentPrompted = true;
  }

  /** Logout, or a successful connection. */
  public clearAll(): void {
    this.clearReason();
    this.clearNotice();
    this._consentPrompted = false;
  }

  private read(): GmailGuardReason | null {
    const stored = this.storage?.getItem(GMAIL_GUARD_KEY) ?? null;
    return GUARD_REASONS.find(r => r === stored) ?? null;
  }

  private get storage(): Storage | null {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  }
}
