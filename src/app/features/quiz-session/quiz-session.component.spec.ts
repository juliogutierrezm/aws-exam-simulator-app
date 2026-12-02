import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { AttemptQuestion } from '../../core/api/api.models';
import { ApiQuizSession, AttemptSessionService } from '../../core/api/attempt-session.service';
import { ExamTimerService } from '../../core/services/exam-timer.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { QuizSessionComponent } from './quiz-session.component';

const question: AttemptQuestion = {
  questionId: 'question-1', examId: 'saa-e01', certificationId: 'SAA-C03', catalogVersion: '1.0.0',
  examDomain: 'Diseño seguro', selectCount: 2,
  question: { scenario: 'Escenario', options: ['A', 'B', 'C', 'D'].map(id => ({ id, text: `Opción ${id}` })) },
};

describe('QuizSessionComponent API answer flow', () => {
  let remoteSession: ReturnType<typeof signal<ApiQuizSession | null>>;
  let setAnswer: jasmine.Spy;
  let setCurrentIndex: jasmine.Spy;
  let restoreAttempt: jasmine.Spy;
  let cancelAttempt: jasmine.Spy;
  let clearCurrent: jasmine.Spy;
  let confirmRemoteDiscard: jasmine.Spy;
  let router: { url: string; navigate: jasmine.Spy };
  let timer: ExamTimerService;

  function createSession(): ApiQuizSession {
    return {
      attempt: { attemptId: 'attempt-1', mode: 'PRACTICE', status: 'IN_PROGRESS', startedAt: new Date().toISOString(), questionIds: ['question-1'], answers: [] } as any,
      questions: [question], currentIndex: 0, answers: {}, saveStatus: {}, saveErrors: {}, timingMode: 'untimed',
    };
  }

  beforeEach(() => {
    question.selectCount = 2;
    remoteSession = signal<ApiQuizSession | null>(null);
    setAnswer = jasmine.createSpy('setAnswer').and.callFake((questionId, answer) => {
      const session = remoteSession();
      if (session) remoteSession.set({ ...session, answers: { ...session.answers, [questionId]: answer } });
    });
    setCurrentIndex = jasmine.createSpy('setCurrentIndex');
    restoreAttempt = jasmine.createSpy('restoreAttempt').and.callFake(async () => {
      const session = createSession();
      remoteSession.set(session);
      return session;
    });
    cancelAttempt = jasmine.createSpy('cancelAttempt').and.callFake(async () => {
      remoteSession.set(null);
      return 'CANCELLED';
    });
    clearCurrent = jasmine.createSpy('clearCurrent').and.callFake(() => remoteSession.set(null));
    confirmRemoteDiscard = jasmine.createSpy('confirmRemoteDiscard').and.resolveTo(true);
    router = { url: '/practice/session?attemptId=attempt-1', navigate: jasmine.createSpy().and.resolveTo(true) };
    const currentQuestion = computed(() => {
      const session = remoteSession();
      return session?.questions.find(item => item.questionId === session.attempt.questionIds[session.currentIndex]) ?? null;
    });
    const attemptService = {
      session: remoteSession.asReadonly(),
      currentQuestion,
      currentQuestionId: computed(() => currentQuestion()?.questionId ?? null),
      pendingSaveCount: signal(0),
      restoreAttempt,
      setAnswer,
      setCurrentIndex,
      setMarked: jasmine.createSpy(),
      retryAnswer: jasmine.createSpy(),
      completeAttempt: jasmine.createSpy(),
      cancelAttempt,
      clearCurrent,
    };
    TestBed.configureTestingModule({
      imports: [QuizSessionComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ attemptId: 'attempt-1' }), url: [{ path: 'practice' }] } } },
        { provide: AttemptSessionService, useValue: attemptService },
        { provide: SessionActionsService, useValue: { confirmRemoteFinish: jasmine.createSpy().and.resolveTo(false), confirmRemoteDiscard, confirmLeaveRemote: jasmine.createSpy().and.resolveTo(true) } },
      ],
    });
  });

  function create(): QuizSessionComponent {
    const component = TestBed.createComponent(QuizSessionComponent).componentInstance;
    timer = TestBed.inject(ExamTimerService);
    return component;
  }

  it('sends the latest multi-select selection through the remote session service', async () => {
    const component = create();
    await restoreAttempt.calls.mostRecent().returnValue;
    component.toggle('A');
    component.toggle('C');
    expect(setAnswer).toHaveBeenCalledTimes(2);
    expect(setAnswer.calls.mostRecent().args).toEqual(['question-1', { selectedAnswers: ['A', 'C'], markedForReview: false }]);
  });

  it('keeps a single-select answer replaceable and does not reveal a local answer key', async () => {
    question.selectCount = 1;
    const component = create();
    await restoreAttempt.calls.mostRecent().returnValue;
    component.toggle('A');
    component.toggle('B');
    expect(setAnswer.calls.mostRecent().args[1].selectedAnswers).toEqual(['B']);
    expect('correctAnswers' in question).toBeFalse();
  });

  it('treats timer expiry as visual only and still permits answer selection', async () => {
    const component = create();
    await restoreAttempt.calls.mostRecent().returnValue;
    timer.expired.set(true);
    component.toggle('B');
    expect(setAnswer).toHaveBeenCalled();
  });

  it('confirms discard, cancels remotely, clears local state, and returns to Home', async () => {
    const component = create();
    await restoreAttempt.calls.mostRecent().returnValue;
    await component.discard();
    expect(confirmRemoteDiscard).toHaveBeenCalledOnceWith('PRACTICE');
    expect(cancelAttempt).toHaveBeenCalledOnceWith('attempt-1');
    expect(remoteSession()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/'], { state: { message: 'Intento descartado. Ya puedes iniciar otra práctica o examen.' } });
  });

  it('keeps the remote session visible when discarding fails so the user can retry', async () => {
    const component = create();
    await restoreAttempt.calls.mostRecent().returnValue;
    cancelAttempt.and.rejectWith(new Error('No se pudo confirmar'));
    await component.discard();
    expect(remoteSession()?.attempt.attemptId).toBe('attempt-1');
    expect(component.cancelError()).toContain('No se pudo confirmar');
  });

  it('does not render the mock discussion in an active DEV attempt', async () => {
    const fixture = TestBed.createComponent(QuizSessionComponent);
    fixture.autoDetectChanges();
    await restoreAttempt.calls.mostRecent().returnValue;
    const session = remoteSession()!;
    remoteSession.set({ ...session, answers: { 'question-1': { selectedAnswers: ['A'], markedForReview: false } }, saveStatus: { 'question-1': 'saved' } });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('app-question-discussion')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Debate de la comunidad');
  });
});
