import { TestBed } from '@angular/core/testing';
import { GMAIL_GUARD_KEY } from '../../shared/constants/aliases';
import { AuthService } from './auth.service';
import { GmailGuardService } from './gmail-guard.service';

describe('AuthService.logout', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('removes the token, de-authenticates and clears the Gmail loop guard', () => {
    const auth = TestBed.inject(AuthService);
    auth.setToken('jwt');
    TestBed.inject(GmailGuardService).setReason('declined');
    expect(auth.isAuthenticated).toBeTrue();

    auth.logout();

    expect(localStorage.getItem('authToken')).toBeNull();
    expect(auth.isAuthenticated).toBeFalse();
    expect(sessionStorage.getItem(GMAIL_GUARD_KEY)).toBeNull();
  });

  it('still runs setAuthentication(false) when localStorage is unavailable', () => {
    const auth = TestBed.inject(AuthService);
    auth.setAuthentication(true);
    const removeItem = spyOn(Storage.prototype, 'removeItem').and.callThrough();
    Object.defineProperty(auth, 'isLocalStorage', { get: () => false });
    const setAuth = spyOn(auth, 'setAuthentication').and.callThrough();

    auth.logout();

    expect(setAuth).toHaveBeenCalledOnceWith(false);
    expect(removeItem).not.toHaveBeenCalledWith('authToken');
  });
});
