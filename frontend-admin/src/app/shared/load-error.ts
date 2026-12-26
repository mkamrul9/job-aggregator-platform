// frontend-admin/src/app/shared/load-error.ts
import { MonoTypeOperatorFunction, catchError, of } from 'rxjs';

/** For lists: shows a message on the page, instead of leaving it blank, when the server refuses or does not answer. */
export function orShowError<T>(page: { loadError: string }): MonoTypeOperatorFunction<T[]> {
  return catchError(() => {
    page.loadError = 'We could not load everything on this page. Reload it, or sign in again if your access key has expired.';
    return of<T[]>([]);
  });
}
