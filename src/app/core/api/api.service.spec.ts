import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { ApiService } from './api.service';

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;
  const baseUrl = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('calls the catalogue and creates an attempt with typed request bodies', () => {
    api.getQuestions({ examId: 'saa-e01', limit: 25, nextToken: 'opaque token' }).subscribe();
    const catalogue = http.expectOne(request => request.url === `${baseUrl}/questions`);
    expect(catalogue.request.params.get('examId')).toBe('saa-e01');
    expect(catalogue.request.params.get('limit')).toBe('25');
    expect(catalogue.request.params.get('nextToken')).toBe('opaque token');
    catalogue.flush({ items: [], nextToken: 'next' });

    const createBody = {
      mode: 'PRACTICE' as const,
      certificationId: 'SAA-C03',
      questionCount: 10,
      filters: { service: 'amazon-s3', selectCount: 2 },
    };
    api.createAttempt(createBody).subscribe();
    const create = http.expectOne(`${baseUrl}/attempts`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(createBody);
    create.flush({ attemptId: 'attempt-1' });
  });

  it('cancels an attempt using its encoded identifier', () => {
    api.cancelAttempt('attempt/1').subscribe();
    const cancel = http.expectOne(`${baseUrl}/attempts/attempt%2F1/cancel`);
    expect(cancel.request.method).toBe('POST');
    expect(cancel.request.body).toEqual({});
    cancel.flush({ attemptId: 'attempt/1', status: 'CANCELLED', cancelledAt: '2026-12-01T12:00:00.000Z' });
  });

  it('exposes state, assigned questions, answer, completion and result endpoints', () => {
    api.getAttempt('attempt/1').subscribe();
    expect(http.expectOne(`${baseUrl}/attempts/attempt%2F1`).request.method).toBe('GET');

    api.getAttemptQuestions('a1').subscribe();
    expect(http.expectOne(`${baseUrl}/attempts/a1/questions`).request.method).toBe('GET');

    const answer = { selectedAnswers: ['A', 'C'], markedForReview: true };
    api.updateAnswer('a1', 'q/1', answer).subscribe();
    const update = http.expectOne(`${baseUrl}/attempts/a1/answers/q%2F1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(answer);

    api.completeAttempt('a1').subscribe();
    const complete = http.expectOne(`${baseUrl}/attempts/a1/complete`);
    expect(complete.request.method).toBe('POST');
    expect(complete.request.body).toEqual({});

    api.getAttemptResult('a1').subscribe();
    expect(http.expectOne(`${baseUrl}/attempts/a1/result`).request.method).toBe('GET');
    http.match(() => true).forEach(request => request.flush({}));
  });

  it('exposes user history and statistics queries', () => {
    api.getUserAttempts({ mode: 'EXAM', status: 'COMPLETED', limit: 10, nextToken: 'token' }).subscribe();
    const history = http.expectOne(request => request.url === `${baseUrl}/users/me/attempts`);
    expect(history.request.params.get('mode')).toBe('EXAM');
    expect(history.request.params.get('status')).toBe('COMPLETED');
    expect(history.request.params.get('nextToken')).toBe('token');
    history.flush({ items: [], count: 0, nextToken: null });

    api.getUserStatistics({ certificationId: 'SAA-C03', mode: 'PRACTICE' }).subscribe();
    const statistics = http.expectOne(request => request.url === `${baseUrl}/users/me/statistics`);
    expect(statistics.request.params.get('certificationId')).toBe('SAA-C03');
    expect(statistics.request.params.get('mode')).toBe('PRACTICE');
    statistics.flush({});
  });
});
