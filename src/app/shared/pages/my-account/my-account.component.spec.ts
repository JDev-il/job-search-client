import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GmailStatusResponse } from '../../../core/models/gmail.interface';
import { ApiConfigService } from '../../../core/services/configuration.service';
import { GmailGuardService } from '../../../core/services/gmail-guard.service';
import { StateService } from '../../services/state.service';
import { WindowService } from '../../services/window.service';
import { AccountComponent } from './my-account.component';

const GOOGLE_URL = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x';

describe('MyAccountComponent', () => {
  let component: AccountComponent;
  let fixture: ComponentFixture<AccountComponent>;
  let http: HttpTestingController;
  let apiConfig: ApiConfigService;
  let windowStub: { redirect: jasmine.Spy; search: jasmine.Spy; origin: jasmine.Spy };

  const el = (): HTMLElement => fixture.nativeElement;
  const statusUrl = () => apiConfig.getAuthUrl(apiConfig.internal.auth.gmailStatus);
  const button = (selector: string) => el().querySelector(selector) as HTMLButtonElement | null;
  const setStatus = (res: GmailStatusResponse) => {
    const state = TestBed.inject(StateService);
    state._gmailStatus.set(res);
    state._gmailEmail.set(res.status === 'connected' ? res.gmailEmail : null);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.clear();
    localStorage.setItem('authToken', 'jwt');
    windowStub = {
      redirect: jasmine.createSpy('redirect'),
      search: jasmine.createSpy('search').and.returnValue(''),
      origin: jasmine.createSpy('origin').and.returnValue('http://localhost:4200'),
    };
    await TestBed.configureTestingModule({
      imports: [AccountComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WindowService, useValue: windowStub },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    apiConfig = TestBed.inject(ApiConfigService);
    fixture = TestBed.createComponent(AccountComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('what the Gmail row says, per status', () => {
    it('connected: mailbox + Disconnect', () => {
      setStatus({ status: 'connected', gmailEmail: 'me@gmail.com', authUrl: null });
      expect(el().textContent).toContain('Connected as me@gmail.com');
      expect(button('.disconnect-btn')).not.toBeNull();
    });

    it('missing: Connect Gmail only', () => {
      setStatus({ status: 'missing', gmailEmail: null, authUrl: GOOGLE_URL });
      expect(el().textContent).toContain('Not connected');
      expect(button('.connect-btn')?.textContent).toContain('Connect Gmail');
      expect(button('.disconnect-btn')).toBeNull();
    });

    it('mismatched: says so, offers Reconnect and Disconnect (and does not claim "Connected as")', () => {
      setStatus({ status: 'mismatched', gmailEmail: 'other@gmail.com', authUrl: GOOGLE_URL });
      expect(el().textContent).toContain("other@gmail.com doesn't match");
      expect(el().textContent).not.toContain('Connected as');
      expect(button('.connect-btn')?.textContent).toContain('Reconnect Gmail');
      expect(button('.disconnect-btn')).not.toBeNull();
    });

    it('expired: says so, offers Reconnect and Disconnect', () => {
      setStatus({ status: 'expired', gmailEmail: 'me@gmail.com', authUrl: GOOGLE_URL });
      expect(el().textContent).toContain('Connection expired for me@gmail.com');
      expect(button('.connect-btn')?.textContent).toContain('Reconnect Gmail');
      expect(button('.disconnect-btn')).not.toBeNull();
    });
  });

  describe('connect', () => {
    it('redirects the same tab to status.authUrl: no popup, no message listener', () => {
      const open = spyOn(window, 'open');
      const addListener = spyOn(window, 'addEventListener').and.callThrough();
      setStatus({ status: 'missing', gmailEmail: null, authUrl: GOOGLE_URL });

      button('.connect-btn')!.click();
      http.expectOne(statusUrl()).flush({ status: 'missing', gmailEmail: null, authUrl: GOOGLE_URL });

      expect(windowStub.redirect).toHaveBeenCalledOnceWith(GOOGLE_URL);
      expect(open).not.toHaveBeenCalled();
      expect(addListener.calls.allArgs().some(([type]) => type === 'message')).toBeFalse();
    });

    it('works even when the loop guard is set (the user asked for it)', () => {
      TestBed.inject(GmailGuardService).setReason('declined');
      setStatus({ status: 'expired', gmailEmail: 'me@gmail.com', authUrl: GOOGLE_URL });
      button('.connect-btn')!.click();
      http.expectOne(statusUrl()).flush({ status: 'expired', gmailEmail: 'me@gmail.com', authUrl: GOOGLE_URL });
      expect(windowStub.redirect).toHaveBeenCalledOnceWith(GOOGLE_URL);
    });
  });

  describe('disconnect', () => {
    it('only calls the disconnect endpoint: no immediate redirect, no status re-check, guard set', () => {
      setStatus({ status: 'connected', gmailEmail: 'me@gmail.com', authUrl: null });
      button('.disconnect-btn')!.click();
      http.expectOne(r => r.method === 'DELETE' && r.url === apiConfig.getAuthUrl(apiConfig.internal.auth.gmailDisconnect)).flush(null);
      fixture.detectChanges();

      expect(windowStub.redirect).not.toHaveBeenCalled();
      http.expectNone(statusUrl());
      expect(TestBed.inject(GmailGuardService).reason()).toBe('disconnected');
      expect(el().textContent).toContain('Not connected');
    });
  });
});
