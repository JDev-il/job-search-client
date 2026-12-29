import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { GmailNoticeKind } from '../../../core/models/gmail.interface';
import { GmailNoticeMessagesEnum } from '../../../core/models/enum/messages.enum';
import { GmailConnectionService } from '../../services/gmail-connection.service';

/**
 * Short notice about the Gmail connection with a Connect button. Dismissing
 * only hides it; the loop guard that stops automatic redirects stays set.
 */
@Component({
  selector: 'app-gmail-notice',
  imports: [MatButtonModule],
  templateUrl: './gmail-notice.component.html',
  styleUrl: './gmail-notice.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GmailNoticeComponent {
  private readonly connection = inject(GmailConnectionService);

  public readonly kind = this.connection.notice;
  public readonly isError = computed(() => {
    const kind = this.kind();
    return kind === 'failed' || kind === 'mismatch' || kind === 'mismatched';
  });
  public readonly connectLabel = computed(() => {
    const kind = this.kind();
    return kind === 'expired' || kind === 'mismatched' || kind === 'mismatch' ? 'Reconnect Gmail' : 'Connect Gmail';
  });
  public readonly text = computed(() => {
    const kind = this.kind();
    return kind ? this.messageFor(kind) : '';
  });

  public connect(): void {
    this.connection.connect();
  }

  public dismiss(): void {
    this.connection.dismissNotice();
  }

  private messageFor(kind: GmailNoticeKind): string {
    const loginEmail = this.connection.loginEmail();
    const mailbox = this.connection.status()?.gmailEmail ?? null;
    switch (kind) {
      case 'mismatch':
        return loginEmail
          ? `That Google account doesn't match the one you signed in with. Pick the same address you signed in with (${loginEmail}).`
          : GmailNoticeMessagesEnum.mismatchGeneric;
      case 'mismatched':
        return loginEmail && mailbox
          ? `The connected Gmail address (${mailbox}) doesn't match the one you signed in with (${loginEmail}). Reconnect using ${loginEmail}.`
          : GmailNoticeMessagesEnum.mismatchedGeneric;
      case 'declined':
        return GmailNoticeMessagesEnum.declined;
      case 'failed':
        return GmailNoticeMessagesEnum.failed;
      case 'disconnected':
        return GmailNoticeMessagesEnum.disconnected;
      case 'expired':
        return GmailNoticeMessagesEnum.expired;
      case 'missing':
        return GmailNoticeMessagesEnum.missing;
    }
  }
}
