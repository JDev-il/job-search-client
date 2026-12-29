import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { GMAIL_RECONNECT_CODE } from '../../shared/constants/aliases';
import { GmailConnectionService } from '../../shared/services/gmail-connection.service';
import { ApiConfigService } from '../services/configuration.service';

/**
 * A 409 with `code: "GMAIL_RECONNECT_REQUIRED"` means the Gmail connection
 * must be re-established. It is NOT a session expiry: nothing here (or in
 * authErrorInterceptor, which only reacts to 401) may log the user out.
 *
 * The error is re-thrown untouched so the caller's own error handling (e.g.
 * a sync spinner) still runs; this only kicks off a status re-check, which
 * then follows the normal redirect/notice rules.
 *
 * The status request itself is skipped so a failing re-check can't loop.
 */
export const gmailReconnectInterceptor: HttpInterceptorFn = (req, next) => {
  const apiConfig = inject(ApiConfigService);
  const connection = inject(GmailConnectionService);
  const statusUrl = apiConfig.getAuthUrl(apiConfig.internal.auth.gmailStatus);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 409 &&
        error.error?.code === GMAIL_RECONNECT_CODE &&
        req.url !== statusUrl
      ) {
        connection.handleReconnectRequired();
      }
      return throwError(() => error);
    })
  );
};
