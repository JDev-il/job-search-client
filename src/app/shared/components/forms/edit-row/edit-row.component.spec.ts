import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ITableDataRow } from '../../../../core/models/table.interface';
import { FormsService } from '../../../services/forms.service';

import { EditRowComponent } from './edit-row.component';

describe('EditRowComponent', () => {
  let component: EditRowComponent;
  let fixture: ComponentFixture<EditRowComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditRowComponent],
      providers: [provideNativeDateAdapter(), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditRowComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('incomingEditForm', TestBed.inject(FormsService).editRowInit({
      status: 'Applied',
      positionType: 'Hybrid',
      positionStack: ['Frontend'],
      applicationPlatform: 'LinkedIn'
    } as unknown as ITableDataRow));
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
