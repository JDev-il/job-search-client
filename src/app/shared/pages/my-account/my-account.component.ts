import { Component, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { GmailStatus } from '../../../core/models/gmail.interface';
import { AuthService } from '../../../core/services/auth.service';
import { FaderDirective } from '../../directives/fader.directive';
import { DataService } from '../../services/data.service';
import { GmailConnectionService } from '../../services/gmail-connection.service';

@Component({
  selector: 'app-my-account',
  imports: [FaderDirective, MatButtonModule],
  templateUrl: './my-account.component.html',
  styleUrl: './my-account.component.scss'
})
export class AccountComponent implements OnInit {
  public accountName = signal<string>('Account');
  constructor(
    private authService: AuthService,
    private dataService: DataService,
    private gmailConnection: GmailConnectionService
  ) { }

  /** The connected mailbox. Only set while the status is "connected". */
  public get gmailEmail(): string | null {
    return this.dataService.isGmailState();
  }

  public get gmailStatus(): GmailStatus | null {
    return this.gmailConnection.status()?.status ?? null;
  }

  /** The stored mailbox when it is mismatched or expired. */
  public get storedMailbox(): string | null {
    return this.gmailConnection.status()?.gmailEmail ?? null;
  }

  ngOnInit(): void {
    if (!this.authService.isBrowser) return;
    this.accountName.set(this.dataService.userData().firstName);
  }

  /** Same-tab redirect to Google using the backend's authUrl (no popup). */
  public gmailConnect(): void {
    if (!this.authService.isBrowser) return;
    this.gmailConnection.connect();
  }

  public gmailDisconnect(): void {
    this.dataService.disconnectGmail().subscribe();
  }
}
