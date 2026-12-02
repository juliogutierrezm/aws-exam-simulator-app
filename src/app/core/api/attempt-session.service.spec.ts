import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from './api.service';
import { AttemptSessionService, AttemptCancelledError, AttemptCreationUncertainError } from './attempt-session.service';
import { AuthService } from '../auth/auth.service';
import { AttemptQuestion } from './api.models';

const question: AttemptQuestion = {
  questionId: 'q-1', examId: 'saa-e01', certificationId: 'SAA-C03', catalogVersion: '1.0.0',
  examDomain: 'secure-architectures', selectCount: 1,
  question: { scenario: 'Scenario', options: [{ id: 'A', text: 'Option A' }, { id: 'B', text: 'Option B' }] },
};

describe('AttemptSessionService', () => {
  let service: AttemptSessionService;
  let api: jasmine.SpyObj<ApiService>;
  let currentUser: ReturnType<typeof signal<{ userId: string; username: string } | null>>;

  beforeEach(() => {
    localStorage.clear();
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getUserAttempts', 'createAttempt', 'getAttempt', 'getAttemptQuestions', 'updateAnswer', 'completeAttempt', 'cancelAttempt', 'getAttemptResult',
    ]);
    currentUser = signal({ userId: 'user-1', username: 'test-user' });
    api.getUserAttempts.and.returnValue(of({ items: [], count: 0, nextToken: null }));
    api.createAttempt.and.returnValue(of({ attemptId: 'attempt-1' } as any));
    api.getAttempt.and.returnValue(of({
      attemptId: 'attempt-1', status: 'IN_PROGRESS', mode: 'PRACTICE', startedAt: '2026-01-01T00:00:00.000Z',
      questionIds: ['q-1'], answers: [],
    } as any));
    api.getAttemptQuestions.and.returnValue(of({ status: 'IN_PROGRESS', questions: [question] } as any));
    api.updateAnswer.and.returnValue(of({ message: 'Answer updated' } as any));
    api.completeAttempt.and.returnValue(of({ status: 'COMPLETED' } as any));
    api.cancelAttempt.and.returnValue(of({ attemptId: 'attempt-1', status: 'CANCELLED', cancelledAt: '2026-01-02T00:00:00.000Z' }));
    TestBed.configureTestingModule({ providers: [
      AttemptSessionService,
      { provide: ApiService, useValue: api },
      { provide: AuthService, useValue: { user: currentUser.asReadonly() } },
    ] });
    service = TestBed.inject(AttemptSessionService);
  });

  afterEach(() => localStorage.clear());

  it('propagates active-attempt query failures instead of returning an empty list', async () => {
    api.getUserAttempts.and.returnValue(throwError(() => new Error('offline')));
    await expectAsync(service.getInProgressAttempts()).toBeRejected();
  });

  it('does not retry an uncertain attempt creation POST', async () => {
    api.createAttempt.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await expectAsync(service.createAttempt({ certificationId: 'SAA-C03', mode: 'PRACTICE', questionCount: 5 }))
      .toBeRejectedWithError(AttemptCreationUncertainError);
    expect(api.createAttempt).toHaveBeenCalledTimes(1);
  });

  it('serializes rapid edits and persists the latest selection last', async () => {
    await service.restoreAttempt('attempt-1');
    const firstSave = new Subject<any>();
    const lastSave = new Subject<any>();
    api.updateAnswer.and.returnValues(firstSave, lastSave);

    service.setAnswer('q-1', { selectedAnswers: ['A'], markedForReview: false });
    service.setAnswer('q-1', { selectedAnswers: ['B'], markedForReview: true });
    expect(api.updateAnswer).toHaveBeenCalledTimes(1);

    firstSave.next({ message: 'Answer updated' });
    firstSave.complete();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(api.updateAnswer).toHaveBeenCalledTimes(2);
    expect(api.updateAnswer.calls.mostRecent().args[2]).toEqual({ selectedAnswers: ['B'], markedForReview: true });

    lastSave.next({ message: 'Answer updated' });
    lastSave.complete();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(service.session()?.answers['q-1']).toEqual({ selectedAnswers: ['B'], markedForReview: true });
    expect(service.session()?.saveStatus['q-1']).toBe('saved');
  });

  it('stops new writes, waits for an in-flight save, and clears the session only after cancellation', async () => {
    const pendingSave = new Subject<any>();
    api.updateAnswer.and.returnValue(pendingSave);
    await service.restoreAttempt('attempt-1');
    service.setAnswer('q-1', { selectedAnswers: ['A'], markedForReview: false });
    const cancellation = service.cancelAttempt('attempt-1');

    service.setAnswer('q-1', { selectedAnswers: ['B'], markedForReview: false });
    service.retryAnswer('q-1');
    expect(api.updateAnswer).toHaveBeenCalledTimes(1);
    expect(api.cancelAttempt).not.toHaveBeenCalled();

    pendingSave.next({ message: 'Answer updated' });
    pendingSave.complete();
    await expectAsync(cancellation).toBeResolvedTo('CANCELLED');
    expect(api.cancelAttempt).toHaveBeenCalledOnceWith('attempt-1');
    expect(service.session()).toBeNull();
    expect(localStorage.getItem('cloudcase-hub:user-1:attempt-ui:attempt-1')).toBeNull();
  });

  it('does not block cancellation when an in-flight answer save fails', async () => {
    api.updateAnswer.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await service.restoreAttempt('attempt-1');
    service.setAnswer('q-1', { selectedAnswers: ['A'], markedForReview: false });
    await expectAsync(service.cancelAttempt('attempt-1')).toBeResolvedTo('CANCELLED');
    expect(api.cancelAttempt).toHaveBeenCalledTimes(1);
    expect(service.session()).toBeNull();
  });

  it('does not restore a cleared session when a late save response arrives', async () => {
    const lateSave = new Subject<any>();
    api.updateAnswer.and.returnValue(lateSave);
    await service.restoreAttempt('attempt-1');
    service.setAnswer('q-1', { selectedAnswers: ['A'], markedForReview: false });
    service.clearCurrent();
    lateSave.next({ message: 'Answer updated' });
    lateSave.complete();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(service.session()).toBeNull();
    expect(localStorage.getItem('cloudcase-hub:user-1:attempt-ui:attempt-1')).toBeNull();
  });

  it('reconciles an uncertain cancellation with the remote state', async () => {
    api.cancelAttempt.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await service.restoreAttempt('attempt-1');
    api.getAttempt.and.returnValue(of({ attemptId: 'attempt-1', status: 'CANCELLED' } as any));
    await expectAsync(service.cancelAttempt('attempt-1')).toBeResolvedTo('CANCELLED');
    expect(service.session()).toBeNull();
  });

  it('removes only the matching user-scoped local checkpoint after a confirmed remote cancel', async () => {
    const key = 'cloudcase-hub:user-1:attempt-ui:attempt-1';
    localStorage.setItem(key, JSON.stringify({ attemptId: 'attempt-1' }));
    localStorage.setItem('cloudcase-hub:user-2:attempt-ui:attempt-1', JSON.stringify({ attemptId: 'attempt-1' }));
    await service.cancelAttempt('attempt-1');
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem('cloudcase-hub:user-2:attempt-ui:attempt-1')).not.toBeNull();
  });

  it('retains the session if cancellation is uncertain and remote verification fails', async () => {
    api.cancelAttempt.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await service.restoreAttempt('attempt-1');
    api.getAttempt.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await expectAsync(service.cancelAttempt('attempt-1')).toBeRejected();
    expect(service.session()?.attempt.attemptId).toBe('attempt-1');
    expect(service.cancelingAttemptId()).toBeNull();
  });

  it('refuses to restore a cancelled attempt before requesting its questions', async () => {
    api.getAttempt.and.returnValue(of({ attemptId: 'attempt-1', status: 'CANCELLED' } as any));
    await expectAsync(service.restoreAttempt('attempt-1')).toBeRejectedWithError(AttemptCancelledError);
    expect(api.getAttemptQuestions).not.toHaveBeenCalled();
  });

  it('blocks completion while an answer save has failed', async () => {
    await service.restoreAttempt('attempt-1');
    api.updateAnswer.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    service.setAnswer('q-1', { selectedAnswers: ['A'], markedForReview: false });
    await new Promise(resolve => setTimeout(resolve, 0));

    await expectAsync(service.completeAttempt()).toBeRejectedWithError(/resuelve los errores/);
    expect(api.completeAttempt).not.toHaveBeenCalled();
    expect(service.session()?.saveStatus['q-1']).toBe('error');
  });

  it('stores attempt UI state under the authenticated user namespace', async () => {
    await service.restoreAttempt('attempt-1');
    service.setAnswer('q-1', { selectedAnswers: ['A'], markedForReview: false });
    await new Promise(resolve => setTimeout(resolve, 0));
    const userScopedKey = 'cloudcase-hub:user-1:attempt-ui:attempt-1';
    expect(localStorage.getItem(userScopedKey)).toContain('attempt-1');
    expect(localStorage.getItem('cloudcase-hub:user-2:attempt-ui:attempt-1')).toBeNull();
  });
});
