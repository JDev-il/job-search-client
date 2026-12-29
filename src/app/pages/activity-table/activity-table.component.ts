import { SelectionModel } from '@angular/cdk/collections';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, DestroyRef, effect, signal, ViewChild, ViewEncapsulation, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule, Sort } from '@angular/material/sort';
import { MatTable, MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, debounceTime, filter, finalize, forkJoin, of, Subject, switchMap, tap, throwError, timer } from 'rxjs';
import { ConsentDialogTitlesEnum, DialogBodyMessagesEnum, NoDataTextEnum } from '../../core/models/enum/messages.enum';
import { PositionStackEnum } from '../../core/models/enum/table-data.enum';
import { FormEnum } from '../../core/models/enum/utils.enum';
import { BaseDialogComponent } from '../../shared/base/dialog-base.component';
import { SpinnerComponent } from '../../shared/components/spinner/spinner.component';
import { AnimationDurations } from '../../shared/constants/limitation-values';
import { FaderDirective } from '../../shared/directives/fader.directive';
import { DataService } from '../../shared/services/data.service';
import { FormsService } from '../../shared/services/forms.service';
import { GmailConnectionService } from '../../shared/services/gmail-connection.service';
import { ITableDataRow } from './../../core/models/table.interface';
import { UIService } from './../../shared/services/ui.service';
@Component({
  selector: 'app-activity-table',
  templateUrl: './activity-table.component.html',
  styleUrl: './activity-table.component.scss',
  imports: [
    SpinnerComponent,
    FaderDirective,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatButtonModule,
    MatFormFieldModule,
    MatCheckboxModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    CommonModule,
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ActivityTableComponent extends BaseDialogComponent {
  private destroy$ = new Subject<void>();
  private filter$ = new Subject<string>();
  public positionStack: WritableSignal<PositionStackEnum[]> = signal<PositionStackEnum[]>([]);
  public selectedRows: WritableSignal<ITableDataRow[]> = signal<ITableDataRow[]>([]);
  public displayedColumns: string[] = [];
  public dataSource = new MatTableDataSource([] as ITableDataRow[]);
  public selection = new SelectionModel<ITableDataRow>(true, []);
  public localSpinner: WritableSignal<boolean> = signal<boolean>(false);
  public testingData = signal([] as ITableDataRow[]);
  public noDataText = NoDataTextEnum;
  /** False until the Gmail status check has settled (and stays false while redirecting to Google). */
  public readonly gmailGateReady: WritableSignal<boolean> = signal<boolean>(false);

  public readonly isDataExistsComputed = computed(() => this.dataService.isDataExists());
  public readonly selectedCount = computed(() => this.selectedRows().length);
  public readonly isChecked = computed(() => this.selectedCount() > 0 && this.isAllSelected());
  public readonly isCheckedNotAll = computed(() => this.selectedCount() > 0 && this.selectedCount() < this.dataSource.data.length);
  public readonly isAllSelected = computed(() => this.selectedCount() === this.dataSource.data.length && this.dataSource.data.length > 0);

  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild(MatTable) table!: MatTable<ITableDataRow[]>;

  constructor(
    private cd: ChangeDetectorRef,
    private formService: FormsService,
    private dataService: DataService,
    private uiService: UIService,
    private destroyRef: DestroyRef,
    private gmailConnection: GmailConnectionService,
    private readonly matDialog: MatDialog) {
    super(matDialog);
    this.displayedColumns = this.uiService.displayColumns;
    this.initGmailGate();
    effect(() => {
      if (this.dataService.getDestroyedState()) return;
      const dataUser = this.dataService.dataUserResponse$;
      if (dataUser && dataUser.userId) {
        this.dataSource.sort = this.sort;
        if (this.dataService.isCachedRequest()) {
          this.dataService.authorizedUserDataRequest().subscribe({
            next: (data: ITableDataRow[]) => {
              this.dataSource.data = data as ITableDataRow[];
            },
            error: () => throwError(() => console.error('Error with data rendering'))
          })
        } else {
          this.dataSource.data = this.dataService.tableDataResponse();
        }
        if (this.verifyLastSortedData) {
          this.dataSource.data = this.dataService.lastSortedDataSource();
        }
      }
      timer(1000).pipe(
        takeUntilDestroyed(this.destroyRef),
        filter(() => this.isInitialDataDialog),
        tap(() => {
          this.openDialog(
            {
              consent: {
                title: ConsentDialogTitlesEnum.congrats,
                body: [DialogBodyMessagesEnum.successMessage, DialogBodyMessagesEnum.autoTrackerMessage]
              }
            }, AnimationDurations.fast);
        })
      ).subscribe();
    });
    this.filter$.pipe(
      tap(() => this.localSpinner.set(true)),
      debounceTime(800),
      switchMap(value => [value])
    ).subscribe(value => {
      this.dataSource.filter = value;
      this.localSpinner.set(false);
    });

    this.destroyRef.onDestroy(() => {
      this.dataService.markAsDestroyed();
      this.dataService.resetDestroyed();
      this.destroy$.next();
      this.destroy$.complete();
    })
  }

  /**
   * Runs alongside the data request below (the effect), not after it: the
   * table just isn't rendered until the status is known. mismatched/expired
   * leave for Google right away (the spinner stays up); missing offers the
   * consent dialog, or a notice with a Connect button if the user declined.
   */
  private initGmailGate(): void {
    this.gmailConnection.gateActivity().pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(outcome => {
      if (outcome === 'redirecting') {
        return;
      }
      this.gmailGateReady.set(true);
      if (outcome === 'consent' && !this.isInitialDataDialog) {
        // Never stack on a dialog the user is in (e.g. the add form): leave the notice instead.
        if (this.matDialog.openDialogs.length) {
          this.gmailConnection.enforce(this.gmailConnection.status(), { allowConsentPrompt: false });
          return;
        }
        this.openDialog({
          consent: {
            title: ConsentDialogTitlesEnum.welcome,
            body: [DialogBodyMessagesEnum.welcomeMessage, DialogBodyMessagesEnum.autoTrackerMessage]
          }
        }, AnimationDurations.fast);
      }
    });
  }

  public isGmailConnected(): string | null {
    return this.dataService.isGmailState();
  }
  public rowColorSwitch(row: ITableDataRow): string {
    return this.uiService.colorSwitch(row);
  };

  public applyFilter(event: KeyboardEvent): void {
    this.filter$.next((event.target as HTMLInputElement).value.trim().toLowerCase());
  }

  public toggleAllRows(): void {
    if (this.isAllSelected()) {
      this.selection.clear();
    } else {
      this.selection.select(...this.dataSource.data);
    }
    this.syncSelectedRows();
    this.updateTable();
  }

  public onToggleRow(row: ITableDataRow): void {
    this.selection.toggle(row);
    this.syncSelectedRows();
  }

  public isSelected(row: ITableDataRow): boolean {
    return this.selection.isSelected(row);
  }

  public selectRow(row: ITableDataRow): void {
    const rows = [...this.selectedRows()];
    const selectedRowIndex = rows.findIndex(r => r.jobId === row.jobId);
    if (selectedRowIndex === -1) {
      rows.push(row);
    } else {
      rows.splice(selectedRowIndex, 1);
    }
    this.selectedRows.set(rows);
  }

  public addNewRow(): void {
    this.selection.clear();
    this.openDialog({ form: { formTitle: FormEnum.add, formType: this.formService.tableRowInit() } })
  }

  public editSelectedRow(row: ITableDataRow): void {
    this.selection.clear();
    const editForm = this.formService.editRowInit(row);
    this.openDialog({ form: { formTitle: FormEnum.edit, formType: editForm } });
  }

  public removeSelectedRows() {
    if (this.isAllSelected()) {
      this.dataSource = new MatTableDataSource([] as ITableDataRow[]);
    } else {
      const selectedJobIds = new Set(this.selectedRows().map((row) => row.jobId));
      const filteredDataSource = this.dataSource.data.filter(row => !selectedJobIds.has(row.jobId));
      this.dataService.setLastSortedDataSource(filteredDataSource);
      this.dataSource.data = filteredDataSource;
    }
    this.dataService.removeMultipleRows(this.selectedRows(), FormEnum.remove).subscribe();
    this.selectedRows.set([] as ITableDataRow[]);
    this.selection.clear();
    this.syncSelectedRows();
    this.updateTable();
    this.cd.detectChanges();
  }

  public sortData(sort: Sort): void {
    if (sort.direction === '') {
      return;
    }
    this.dataSource.data = this.uiService.sortDataSource(this.dataSource.data, sort);
    this.dataService.setLastSortedDataSource(this.dataSource.data);
  }

  public isHunchLength(length: number): boolean {
    return length > 250;
  }

  public syncTable(): void {
    if (this.dataService.isGmailState()) {
      this.localSpinner.set(true);
      forkJoin({
        table: this.dataService.refreshTableData(),
        suggestions: this.dataService.pendingActionsRequest().pipe(catchError(() => of([]))),
      }).pipe(finalize(() => this.localSpinner.set(false)))
        .subscribe({ error: (e) => console.error(e) });
    }
  }

  private get verifyLastSortedData(): boolean {
    return this.dataService.lastSortedDataSource() && this.dataService.lastSortedDataSource().length > 0;
  }

  private get isInitialDataDialog(): boolean {
    return !this.dataService.isDataExists() &&
      !this.dataService.isInitialData() &&
      !this.dataService.gmailConsentState()
  }

  private updateTable() {
    if (!this.dataSource.data.length) {
      this.dataService.setIsDataExists(false);
    }
    this.dataSource._updateChangeSubscription();
    this.table.renderRows();
  }

  private syncSelectedRows(): void {
    this.selectedRows.set([...this.selection.selected]);
  }
}
