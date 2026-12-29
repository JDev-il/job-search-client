import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';

import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideClientHydration } from '@angular/platform-browser';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { authErrorInterceptor, authTokenInterceptor } from './core/interceptors/auth.interceptor';
import { gmailContractMockInterceptor } from './core/interceptors/gmail-contract-mock.interceptor';
import { gmailReconnectInterceptor } from './core/interceptors/gmail-reconnect.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideNativeDateAdapter(),
    provideClientHydration(),
    provideHttpClient(withFetch(), withInterceptors([
      authTokenInterceptor,
      authErrorInterceptor,
      // Sees a 409 before authErrorInterceptor does; never logs out.
      gmailReconnectInterceptor,
      // Dev only, off by default. Last, so its fake responses and 409s travel
      // back out through the interceptors above, like the real backend's.
      ...(environment.gmailContractMock ? [gmailContractMockInterceptor] : [])
    ])),
    provideCharts(withDefaultRegisterables())
  ]
};
