import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsService } from '../../../services/forms.service';

import { AddRowComponent } from './add-row.component';

describe('FormComponent', () => {
  let component: AddRowComponent;
  let fixture: ComponentFixture<AddRowComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddRowComponent],
      providers: [provideNativeDateAdapter(), provideHttpClient(), provideHttpClientTesting()]
    })
      .compileComponents();

    fixture = TestBed.createComponent(AddRowComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('newAddRowForm', TestBed.inject(FormsService).tableRowInit());
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
