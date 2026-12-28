import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GmailGuardService } from '../../../core/services/gmail-guard.service';
import { GMAIL_GUARD_KEY } from '../../constants/aliases';
import { RoutingService } from '../../services/routing.service';
import { WindowService } from '../../services/window.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to the privacy policy and the terms', () => {
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(page.querySelector('a[href="/terms"]')).not.toBeNull();
  });
});

describe('LoginComponent: Google sign-in return (/login?google_token=...&gmail=...)', () => {
  let toDashboard: jasmine.Spy;
  let search = '';

  function create(): LoginComponent {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    search = '';
    toDashboard = jasmine.createSpy('toDashboard');
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WindowService, useValue: { search: () => search, origin: () => 'http://localhost:4200', redirect: () => { } } },
        { provide: RoutingService, useValue: { toDashboard, toRegister: () => { }, toLogin: () => { } } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('no gmail param: stores the token, goes to the dashboard, records nothing (status is checked later)', () => {
    search = '?google_token=jwt-1';
    create();
    expect(localStorage.getItem('authToken')).toBe('jwt-1');
    expect(toDashboard).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(GmailGuardService).reason()).toBeNull();
    expect(TestBed.inject(GmailGuardService).notice()).toBeNull();
  });

  for (const result of ['declined', 'mismatch', 'failed'] as const) {
    it(`gmail=${result}: carries the result to the dashboard (guard + notice)`, () => {
      search = `?google_token=jwt-1&gmail=${result}`;
      create();
      expect(localStorage.getItem('authToken')).toBe('jwt-1');
      expect(toDashboard).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(GmailGuardService).reason()).toBe(result);
      expect(TestBed.inject(GmailGuardService).notice()).toBe(result);
    });
  }

  it('gmail=connected: no guard, no notice', () => {
    sessionStorage.setItem(GMAIL_GUARD_KEY, 'declined');
    search = '?google_token=jwt-1&gmail=connected';
    create();
    expect(TestBed.inject(GmailGuardService).reason()).toBeNull();
    expect(TestBed.inject(GmailGuardService).notice()).toBeNull();
    expect(toDashboard).toHaveBeenCalledTimes(1);
  });

  it('a gmail param without a token is ignored', () => {
    search = '?gmail=declined';
    create();
    expect(toDashboard).not.toHaveBeenCalled();
    expect(TestBed.inject(GmailGuardService).reason()).toBeNull();
  });
});
