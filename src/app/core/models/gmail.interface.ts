export interface IGmailResponse {
  userId: number,
  updatedAt: Date,
  createdAt: Date,
  googleId: number,
  email: string,
  firstName: string,
  lastName: string,
  gmailEmail: string,
  gmailHistoryId: string
  gmailAccessToken: string,
  gmailTokenExpiry: Date
  gmailRefreshToken: string,
}
export interface GmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  receivedAt: string;
  unread: boolean;
}

/** Health of the Gmail connection, as reported by GET /auth/gmail/status. */
export type GmailStatus = 'connected' | 'missing' | 'mismatched' | 'expired';

export interface GmailStatusResponse {
  status: GmailStatus;
  /** null when status is "missing"; the stored mailbox when "mismatched" or "expired". */
  gmailEmail: string | null;
  /** Direct accounts.google.com consent URL; set whenever status != "connected". */
  authUrl: string | null;
}

/** Value of the ?gmail= param after returning from the Google consent flow. */
export type GmailConnectResult = 'connected' | 'declined' | 'mismatch' | 'failed';

/** Why automatic redirects to Google are paused for this browser session. */
export type GmailGuardReason = 'declined' | 'mismatch' | 'failed' | 'disconnected';

export type GmailNoticeKind = GmailGuardReason | 'missing' | 'expired' | 'mismatched';

/** Outcome of the Activity Table's Gmail check. */
export type GmailGateOutcome = 'ok' | 'redirecting' | 'consent' | 'blocked';
