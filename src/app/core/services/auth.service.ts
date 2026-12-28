import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { GmailGuardService } from './gmail-guard.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private platformId = inject(PLATFORM_ID);
  private gmailGuard = inject(GmailGuardService);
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
