import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GmailGuardService } from '../../../core/services/gmail-guard.service';
import { GmailConnectionService } from '../../services/gmail-connection.service';
import { StateService } from '../../services/state.service';
import { GmailNoticeComponent } from './gmail-notice.component';

describe('GmailNoticeComponent', () => {
  let fixture: ComponentFixture<GmailNoticeComponent>;
  let guard: GmailGuardService;
  let connection: GmailConnectionService;

  const el = (): HTMLElement => fixture.nativeElement;
  const text = () => el().querySelector('.gmail-notice__text')?.textContent?.trim() ?? null;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GmailNoticeComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    guard = TestBed.inject(GmailGuardService);
    connection = TestBed.inject(GmailConnectionService);
    fixture = TestBed.createComponent(GmailNoticeComponent);
  });

  afterEach(() => sessionStorage.clear());

  it('renders nothing without a notice', () => {
    fixture.detectChanges();
    expect(el().querySelector('.gmail-notice')).toBeNull();
  });

  it('mismatch: tells the user to pick the address they signed in with', () => {
    TestBed.inject(StateService)._usersResponse.set({ email: 'me@work.com' });
    guard.setNotice('mismatch');
    fixture.detectChanges();
    expect(text()).toContain('Pick the same address you signed in with (me@work.com)');
    expect(el().querySelector('.gmail-notice--error')).not.toBeNull();
  });

  it('mismatch: still useful when the login email is not known yet', () => {
    guard.setNotice('mismatch');
    fixture.detectChanges();
    expect(text()).toContain('Pick the same address when you connect Gmail');
  });

  const cases: Array<[Parameters<GmailGuardService['setNotice']>[0], string]> = [
    ['declined', "Gmail wasn't connected"],
    ['failed', "couldn't connect Gmail"],
    ['disconnected', 'Gmail is disconnected'],
    ['missing', "Gmail isn't connected"],
    ['expired', 'has expired'],
  ];
  for (const [kind, expected] of cases) {
    it(`${kind}: shows its short notice`, () => {
      guard.setNotice(kind);
      fixture.detectChanges();
      expect(text()).toContain(expected);
    });
  }

  it('Connect starts the same-tab connect flow', () => {
    const connect = spyOn(connection, 'connect');
    guard.setNotice('declined');
    fixture.detectChanges();
    (el().querySelector('.gmail-notice__connect') as HTMLButtonElement).click();
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('Dismiss hides the notice but keeps the loop guard', () => {
    guard.setReason('declined');
    guard.setNotice('declined');
    fixture.detectChanges();
    (el().querySelector('.gmail-notice__dismiss') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el().querySelector('.gmail-notice')).toBeNull();
    expect(guard.reason()).toBe('declined');
  });
});
