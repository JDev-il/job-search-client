import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { StateService } from '../../shared/services/state.service';
import { GmailGuardService } from './gmail-guard.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private platformId = inject(PLATFORM_ID);
  private gmailGuard = inject(GmailGuardService);
  private state = inject(StateService);
  private isAuthenticated$ = signal<boolean>(false);

  constructor() {
    const tokenExists = !!this.getToken();
    this.isAuthenticated$.set(tokenExists);
  }

  public setAuthentication(state: boolean): void {
    this.isAuthenticated$.set(state);
  }

  public setToken(token: string): void {
    if (this.isLocalStorage) {
      localStorage.setItem('authToken', token);
      this.setAuthentication(true);
    }
  }

  public getToken(): string | null {
    return this.isLocalStorage ? localStorage.getItem('authToken') : null;
  }

  public logout(): void {
    if (this.isLocalStorage) {
      localStorage.removeItem('authToken');
    }
    this.setAuthentication(false);
    this.gmailGuard.clearAll();
    // Root signals outlive the session: the next user must not see this one's mailbox.
    this.state._gmailEmail.set(null);
    this.state._gmailStatus.set(null);
  }

  public get isAuthenticated(): boolean {
    const tokenExists = !!this.getToken();
    const signalState = this.isAuthenticated$();
    if (tokenExists && !signalState) {
      this.isAuthenticated$.set(true);
    }
    return tokenExists || signalState;
  }

  public get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  private get isLocalStorage(): boolean {
    return typeof localStorage !== 'undefined';
  }
}
