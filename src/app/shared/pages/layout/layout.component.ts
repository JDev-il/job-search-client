import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { HelperBaseComponent } from '../../base/helper-base.component';
import { GmailNoticeComponent } from '../../components/gmail-notice/gmail-notice.component';
import { NavigationComponent } from '../../components/navigation/navigation.component';
import { SpinnerComponent } from '../../components/spinner/spinner.component';
import { DataService } from '../../services/data.service';
import { GmailConnectionService } from '../../services/gmail-connection.service';
import { RoutingService } from '../../services/routing.service';

@Component({
  selector: 'app-layout',
  imports: [RouterOutlet, NavigationComponent, SpinnerComponent, GmailNoticeComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LayoutComponent extends HelperBaseComponent implements OnInit {
  constructor(
    dataService: DataService,
    authService: AuthService,
    routingService: RoutingService,
    private gmailConnection: GmailConnectionService
  ) {
    super(dataService, authService, routingService);
  }

  ngOnInit(): void {
    // Keeps the Gmail state fresh. Redirect rules are applied by the Activity Table only.
    this.gmailConnection.checkStatus().subscribe();
  }
}
