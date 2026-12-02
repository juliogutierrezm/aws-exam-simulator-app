import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { authInterceptor, isAuthorizedApiUrl } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let auth: jasmine.SpyObj<AuthService>;
  const questionsUrl = `${environment.apiBaseUrl}/questions`;

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', [
      'getAccessToken', 'refreshAccessToken', 'expireSession',
    ]);
    auth.getAccessToken.and.resolveTo('initial-access-token');
    auth.refreshAccessToken.and.resolveTo('refreshed-access-token');
    auth.expireSession.and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('does not attach tokens to external hosts or API lookalike domains', () => {
    expect(isAuthorizedApiUrl('https://evil.example/questions', environment.apiBaseUrl)).toBeFalse();
    expect(isAuthorizedApiUrl('https://24b6yjuryh.execute-api.us-east-1.amazonaws.com.evil/questions', environment.apiBaseUrl)).toBeFalse();
    expect(isAuthorizedApiUrl(questionsUrl, environment.apiBaseUrl)).toBeTrue();

    const client = TestBed.inject(HttpClient);
    client.get('https://evil.example/resource').subscribe();
    const request = http.expectOne('https://evil.example/resource');
    expect(request.request.headers.has('Authorization')).toBeFalse();
    request.flush({});
    expect(auth.getAccessToken).not.toHaveBeenCalled();
  });

  it('passes the rejected access token and retries with the refreshed token', fakeAsync(() => {
    const client = TestBed.inject(HttpClient);
    client.get(questionsUrl).subscribe();
    flushMicrotasks();
    http.expectOne(questionsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    flushMicrotasks();

    const retry = http.expectOne(questionsUrl);
    expect(auth.refreshAccessToken).toHaveBeenCalledOnceWith('initial-access-token');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer refreshed-access-token');
    retry.flush({ items: [] });
    flushMicrotasks();
    expect(auth.expireSession).not.toHaveBeenCalled();
  }));

  for (const status of [400, 403, 404, 409, 500]) {
    it(`does not expire the session when the successful refresh retry returns HTTP ${status}`, fakeAsync(() => {
      const client = TestBed.inject(HttpClient);
      let requestError: unknown;
      client.get(questionsUrl).subscribe({ error: error => requestError = error });
      flushMicrotasks();
      http.expectOne(questionsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
      flushMicrotasks();
      http.expectOne(questionsUrl).flush({}, { status, statusText: 'Retry error' });
      flushMicrotasks();

      expect(requestError).toEqual(jasmine.any(HttpErrorResponse));
      expect((requestError as HttpErrorResponse).status).toBe(status);
      expect(auth.expireSession).not.toHaveBeenCalled();
    }));
  }

  it('expires the session after the retried request also returns 401', fakeAsync(() => {
    const client = TestBed.inject(HttpClient);
    client.get(questionsUrl).subscribe({ error: () => undefined });
    flushMicrotasks();
    http.expectOne(questionsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    flushMicrotasks();
    http.expectOne(questionsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    flushMicrotasks();

    expect(auth.expireSession).toHaveBeenCalledTimes(1);
  }));

  it('expires the session when token renewal fails', fakeAsync(() => {
    const client = TestBed.inject(HttpClient);
    auth.refreshAccessToken.and.rejectWith(new HttpErrorResponse({ status: 401 }));
    client.get(questionsUrl).subscribe({ error: () => undefined });
    flushMicrotasks();
    http.expectOne(questionsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    flushMicrotasks();

    expect(auth.expireSession).toHaveBeenCalledTimes(1);
  }));

  it('uses the current token when a 401 arrives late for an older token', fakeAsync(() => {
    const client = TestBed.inject(HttpClient);
    auth.getAccessToken.and.resolveTo('newer-current-token');
    auth.refreshAccessToken.and.resolveTo('newer-current-token');
    client.get(questionsUrl).subscribe();
    flushMicrotasks();
    http.expectOne(questionsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    flushMicrotasks();

    expect(auth.refreshAccessToken).toHaveBeenCalledOnceWith('newer-current-token');
    const retry = http.expectOne(questionsUrl);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer newer-current-token');
    retry.flush({});
    flushMicrotasks();
    expect(auth.expireSession).not.toHaveBeenCalled();
  }));

  it('retries concurrent requests with the shared refresh result', fakeAsync(() => {
    let resolveRefresh!: (token: string) => void;
    const refresh = new Promise<string>(resolve => { resolveRefresh = resolve; });
    auth.refreshAccessToken.and.returnValue(refresh);
    const client = TestBed.inject(HttpClient);
    client.get(`${environment.apiBaseUrl}/questions/one`).subscribe();
    client.get(`${environment.apiBaseUrl}/questions/two`).subscribe();
    flushMicrotasks();

    http.expectOne(`${environment.apiBaseUrl}/questions/one`).flush({}, {
      status: 401, statusText: 'Unauthorized',
    });
    http.expectOne(`${environment.apiBaseUrl}/questions/two`).flush({}, {
      status: 401, statusText: 'Unauthorized',
    });
    flushMicrotasks();
    expect(auth.refreshAccessToken).toHaveBeenCalledTimes(2);

    resolveRefresh('shared-refreshed-token');
    flushMicrotasks();
    for (const path of ['one', 'two']) {
      const retry = http.expectOne(`${environment.apiBaseUrl}/questions/${path}`);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer shared-refreshed-token');
      retry.flush({});
    }
    flushMicrotasks();
    expect(auth.expireSession).not.toHaveBeenCalled();
  }));
});
