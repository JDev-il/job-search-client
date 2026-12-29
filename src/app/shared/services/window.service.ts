import { Injectable } from '@angular/core';

/** Thin wrapper over browser globals so they can be stubbed in tests. */
@Injectable({ providedIn: 'root' })
export class WindowService {
  /** Same-tab navigation to an external URL (e.g. Google's consent screen). */
  public redirect(url: string): void {
    window.location.assign(url);
  }

  public search(): string {
    return typeof window !== 'undefined' ? window.location.search : '';
  }

  public origin(): string {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
}
