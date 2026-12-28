import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ApiConfigService } from '../../../core/services/configuration.service';
import { GmailConnectionService } from '../../services/gmail-connection.service';
import { WindowService } from '../../services/window.service';
import { GenericDialogComponent } from './generic-dialog.component';

// Separate from generic-dialog.component.spec.ts, whose scaffold "should create"
// already fails for lack of MAT_DIALOG_DATA.
describe('GenericDialogComponent consent: Connect', () => {
  let dialogRef: { close: jasmine.Spy; afterClosed: jasmine.Spy };
  let windowStub: { redirect: jasmine.Spy; search: jasmine.Spy; origin: jasmine.Spy };
  let http: HttpTestingController;
  let apiConfig: ApiConfigService;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('authToken', 'jwt');
    dialogRef = { close: jasmine.createSpy('close'), afterClosed: jasmine.createSpy('afterClosed').and.returnValue(of(undefined)) };
    windowStub = {
      redirect: jasmine.createSpy('redirect'),
      search: jasmine.createSpy('search').and.returnValue(''),
      origin: jasmine.createSpy('origin').and.returnValue('http://localhost:4200'),
    };
    await TestBed.configureTestingModule({
      imports: [GenericDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { consent: { title: 'Welcome', body: [] } } },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: WindowService, useValue: windowStub },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    apiConfig = TestBed.inject(ApiConfigService);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('records consent, then leaves for Google in the same tab via status.authUrl (no popup)', () => {
    const open = spyOn(window, 'open');
    const fixture = TestBed.createComponent(GenericDialogComponent);
    fixture.detectChanges();

    fixture.componentInstance.onConsentConnect();
    http.expectOne(r => r.method === 'POST' && r.url === apiConfig.getAuthUrl(apiConfig.internal.auth.gmailConsent))
      .flush({ gmailConsent: true });
    http.expectOne(apiConfig.getAuthUrl(apiConfig.internal.auth.gmailStatus))
      .flush({ status: 'missing', gmailEmail: null, authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' });

    expect(windowStub.redirect).toHaveBeenCalledOnceWith('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    expect(dialogRef.close).toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('"Maybe later" does not touch Google', () => {
    const fixture = TestBed.createComponent(GenericDialogComponent);
    fixture.detectChanges();
    const connect = spyOn(TestBed.inject(GmailConnectionService), 'connect');
    fixture.componentInstance.onConsentDismiss();
    expect(connect).not.toHaveBeenCalled();
    expect(windowStub.redirect).not.toHaveBeenCalled();
  });
});
