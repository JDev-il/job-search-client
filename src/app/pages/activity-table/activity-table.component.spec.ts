import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GmailGateOutcome } from '../../core/models/gmail.interface';
import { GmailConnectionService } from '../../shared/services/gmail-connection.service';
import { ActivityTableComponent } from './activity-table.component';

describe('ActivityTableComponent', () => {
  let component: ActivityTableComponent;
  let fixture: ComponentFixture<ActivityTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActivityTableComponent]
    })
      .compileComponents();

    fixture = TestBed.createComponent(ActivityTableComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('ActivityTableComponent: Gmail gate', () => {
  let gate$: Subject<GmailGateOutcome>;
  let gateActivity: jasmine.Spy;
  let component: ActivityTableComponent;
  let fixture: ComponentFixture<ActivityTableComponent>;
  let openDialog: jasmine.Spy;

  beforeEach(async () => {
    gate$ = new Subject<GmailGateOutcome>();
    gateActivity = jasmine.createSpy('gateActivity').and.returnValue(gate$);
    await TestBed.configureTestingModule({
      imports: [ActivityTableComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: GmailConnectionService, useValue: { gateActivity } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ActivityTableComponent);
    component = fixture.componentInstance;
    openDialog = spyOn(component, 'openDialog');
    fixture.detectChanges();
  });

  const gateSpinner = () => (fixture.nativeElement as HTMLElement).querySelector('.gmail-gate');

  it('starts the status check as soon as the table is created, in parallel with the data request', () => {
    expect(gateActivity).toHaveBeenCalledTimes(1);
  });

  it('does not render the table before the status is known', () => {
    expect(component.gmailGateReady()).toBeFalse();
    expect(gateSpinner()).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('table')).toBeNull();
  });

  it('connected -> ready, no dialog', () => {
    gate$.next('ok');
    fixture.detectChanges();
    expect(component.gmailGateReady()).toBeTrue();
    expect(gateSpinner()).toBeNull();
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('mismatched/expired -> redirecting: the table is never rendered', () => {
    gate$.next('redirecting');
    fixture.detectChanges();
    expect(component.gmailGateReady()).toBeFalse();
    expect(gateSpinner()).not.toBeNull();
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('missing -> ready and the consent dialog is offered', () => {
    gate$.next('consent');
    fixture.detectChanges();
    expect(component.gmailGateReady()).toBeTrue();
    expect(openDialog).toHaveBeenCalledTimes(1);
    expect(openDialog.calls.mostRecent().args[0].consent).toBeDefined();
  });

  it('declined / loop guard -> ready, notice only (shown by the layout), no dialog', () => {
    gate$.next('blocked');
    fixture.detectChanges();
    expect(component.gmailGateReady()).toBeTrue();
    expect(openDialog).not.toHaveBeenCalled();
  });
});
