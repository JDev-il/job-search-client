import { Injectable, signal, WritableSignal } from '@angular/core';
import { Subject } from 'rxjs';
import { ChartDataType1, TimelineChartData } from '../../core/models/chart.interface';
import { ButtonsEnum } from '../../core/models/enum/utils.enum';
import { AgentSuggestion } from './../../core/models/agent.interface';
import { ChartTimeLine, City, Country, IFollowUpData } from './../../core/models/data.interface';
import { JobSearchCriteria } from './../../core/models/job-search.interface';
import { ITableDataRow } from './../../core/models/table.interface';
import { AuthUserResponse, UserResponse } from './../../core/models/users.interface';
import { GmailStatusResponse } from './../../core/models/gmail.interface';

@Injectable({ providedIn: 'root' })
export class StateService {
  public readonly spinner = signal<boolean>(true);
  public readonly destroyed$ = signal<boolean>(false);
  public _usersResponse: WritableSignal<AuthUserResponse> = signal<AuthUserResponse>({} as AuthUserResponse);
  public _tableDataResponse: WritableSignal<ITableDataRow[]> = signal<ITableDataRow[]>([]);
  public _dataUserResponse: WritableSignal<UserResponse> = signal({} as UserResponse);
  public _countries: WritableSignal<Country[]> = signal<Country[]>([] as Country[]);
  public _currentCountry: WritableSignal<Country> = signal<Country>({} as Country);
  public _currentCitiesByCountry: WritableSignal<City> = signal<City>({} as City);
  public _companiesList: WritableSignal<string[]> = signal<string[]>([] as string[])
  public _statusPreviewList: WritableSignal<string[]> = signal<string[]>([]);
  public _globalFilteredChartData: WritableSignal<ITableDataRow[]> = signal<ITableDataRow[]>([]);
  public _currentChartData: WritableSignal<ChartDataType1[]> = signal<ChartDataType1[]>([]);
  public _currentTabIndex: WritableSignal<number> = signal(0);
  public _lastSortedDataSource: WritableSignal<ITableDataRow[]> = signal<ITableDataRow[]>([]);
  public _cvProgressTimeline: WritableSignal<ChartTimeLine[]> = signal<ChartTimeLine[]>([]);
  public _isCachedRequest: WritableSignal<boolean> = signal<boolean>(true);
  public _isNewUser: WritableSignal<boolean> = signal<boolean>(false);
  public _currentCountryName: WritableSignal<string> = signal<string>('');
  public _isDataExists = signal<boolean>(false);
  public _isInitialData = signal<boolean>(true);
  public _buttonText = signal<string>(ButtonsEnum.loginunhover);
  public _isFetchingCities = signal(false);
  public _isRegistrationError = signal(false);
  public _chronicalDates = signal<string[]>([]);
  public _daysFilter: WritableSignal<number> = signal(0);
  public _destroy$: Subject<boolean> = new Subject();
  // Charts Data
  public _applicationsChart = signal<ChartDataType1[]>([]);
  public _byStatusChartStatuses = signal<ChartDataType1[]>([]);
  public _byStatusChartCompanies = signal<Record<string, Array<{ name: string; status: string }>>>({});
  public _statusChart = signal<ChartDataType1[]>([]);
  public _statusChartCompanies = signal<Record<string, string[]>>({});
  public _timelineChart = signal<TimelineChartData>({ labels: [], buckets: {} });
  public _followUpData = signal<IFollowUpData | null>(null);

  // AI Agent & MCP
  public _agentSuggestions = signal([] as AgentSuggestion[]);
  public _jobSearchCriterias = signal([] as JobSearchCriteria[]);

  // Gmail
  /** The connected mailbox: only set while the status is "connected". */
  public _gmailEmail = signal<string | null>(null);
  public _gmailStatus = signal<GmailStatusResponse | null>(null);
  public _gmailConsent = signal<boolean | null>(null);
}
