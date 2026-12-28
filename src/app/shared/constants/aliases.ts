export const CONSENT_DECLINED_KEY = 'gmailConsentDeclined';

/** sessionStorage: why automatic Gmail redirects are paused for this browser session. */
export const GMAIL_GUARD_KEY = 'gmailAutoRedirectGuard';
/** Query param the backend appends when it returns from the Google consent flow. */
export const GMAIL_RESULT_PARAM = 'gmail';
/** Error code (JSON root) of a 409 meaning the Gmail connection must be re-established. */
export const GMAIL_RECONNECT_CODE = 'GMAIL_RECONNECT_REQUIRED';
