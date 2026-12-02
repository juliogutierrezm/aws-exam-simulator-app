import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AttemptSessionService, AnswerSaveStatus, ApiQuizSession } from '../../core/api/attempt-session.service';
import { ExamTimerService } from '../../core/services/exam-timer.service';
import { SessionActionsService } from '../../core/services/session-actions.service';
import { appFeatures } from '../../core/config/app-features.config';
import { QuestionDiscussionComponent } from '../../shared/components/question-discussion/question-discussion.component';

@Component({
  selector: 'app-quiz-session',
  standalone: true,
  imports: [QuestionDiscussionComponent],
  templateUrl: './quiz-session.component.html',
  styleUrl: './quiz-session.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizSessionComponent {
  readonly questionDiscussionsEnabled = appFeatures.questionDiscussions;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly quiz = inject(AttemptSessionService);
  private readonly actions = inject(SessionActionsService);
  readonly timer = inject(ExamTimerService);
  readonly session = this.quiz.session;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly finishBusy = signal(false);
  readonly finishError = signal<string | null>(null);
  readonly finishUncertain = signal(false);
  readonly cancelBusy = signal(false);
  readonly cancelError = signal<string | null>(null);
  readonly isExam = computed(() => this.session()?.attempt.mode === 'EXAM');
  readonly timingMode = computed(() => this.session()?.timingMode ?? 'untimed');
  readonly question = this.quiz.currentQuestion;
  readonly selected = computed(() => {
    const questionId = this.question()?.questionId;
    return questionId ? this.session()?.answers[questionId]?.selectedAnswers ?? [] : [];
  });
  readonly answeredCount = computed(() => Object.values(this.session()?.answers ?? {}).filter(answer => answer.selectedAnswers.length > 0).length);
  readonly unansweredCount = computed(() => (this.session()?.attempt.questionIds.length ?? 0) - this.answeredCount());
  readonly currentIndex = computed(() => this.session()?.currentIndex ?? 0);
  readonly isLastQuestion = computed(() => this.currentIndex() + 1 >= (this.session()?.attempt.questionIds.length ?? 0));
  readonly completedElsewhere = computed(() => this.session()?.attempt.status === 'COMPLETED');
  readonly cancelledElsewhere = computed(() => this.session()?.attempt.status === 'CANCELLED');
  readonly isCountdown = computed(() => this.timingMode() === 'countdown');
  readonly isStopwatch = computed(() => this.timingMode() === 'stopwatch');

  constructor() {
    const attemptId = this.route.snapshot.queryParamMap.get('attemptId');
    if (!attemptId) {
      this.loading.set(false);
      this.loadError.set('No se encontró el identificador del intento. Ábrelo desde Inicio.');
      return;
    }
    void this.load(attemptId);
  }

  async load(attemptId = this.route.snapshot.queryParamMap.get('attemptId') ?? ''): Promise<void> {
    if (!attemptId) return;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const session = await this.quiz.restoreAttempt(attemptId);
      const expectedRoute = session.attempt.mode === 'EXAM' ? '/exam/session' : '/practice/session';
      if (this.router.url.split('?')[0] !== expectedRoute) {
        await this.router.navigate([expectedRoute], { queryParams: { attemptId } });
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AttemptCancelledError') {
        await this.router.navigate(['/'], { state: { message: 'Este intento fue descartado y ya no se puede reanudar.' } });
      } else if (error instanceof Error && error.message.includes('ya fue completado')) {
        await this.router.navigate(['/results'], { queryParams: { attemptId } });
      } else {
        this.loadError.set(error instanceof Error ? error.message : 'No se pudo recuperar el intento.');
      }
    } finally {
      this.loading.set(false);
    }
  }

  toggle(optionId: string): void {
    const question = this.question();
    const session = this.session();
    if (!question || !session || session.attempt.status !== 'IN_PROGRESS') return;
    const current = this.selected();
    const next = question.selectCount === 1
      ? [optionId]
      : current.includes(optionId)
        ? current.filter(id => id !== optionId)
        : current.length < question.selectCount ? [...current, optionId] : current;
    const optionIds = question.question.options.map(option => option.id);
    next.sort((left, right) => optionIds.indexOf(left) - optionIds.indexOf(right));
    this.quiz.setAnswer(question.questionId, {
      selectedAnswers: next,
      markedForReview: session.answers[question.questionId]?.markedForReview ?? false,
    });
  }

  next(): void {
    const session = this.session();
    if (!session) return;
    if (session.currentIndex + 1 < session.attempt.questionIds.length) {
      this.quiz.setCurrentIndex(session.currentIndex + 1);
    } else {
      void this.confirmFinish();
    }
  }

  previous(): void { this.quiz.setCurrentIndex(this.currentIndex() - 1); }
  goTo(index: number): void { this.quiz.setCurrentIndex(index); }

  toggleMarked(): void {
    const questionId = this.question()?.questionId;
    if (!questionId) return;
    const answer = this.session()?.answers[questionId];
    this.quiz.setMarked(questionId, !(answer?.markedForReview ?? false));
  }

  isMarked(questionId: string): boolean {
    return this.session()?.answers[questionId]?.markedForReview ?? false;
  }

  isAnswered(questionId: string): boolean {
    return Boolean(this.session()?.answers[questionId]?.selectedAnswers.length);
  }

  saveStatus(questionId: string): AnswerSaveStatus {
    return this.session()?.saveStatus[questionId] ?? 'idle';
  }

  retrySave(questionId: string): void { this.quiz.retryAnswer(questionId); }

  async confirmFinish(): Promise<void> {
    const session = this.session();
    if (!session || session.attempt.status !== 'IN_PROGRESS' || this.finishBusy() || this.cancelBusy()) return;
    if (!this.finishUncertain()) {
      const confirmed = await this.actions.confirmRemoteFinish(session.attempt.mode, this.unansweredCount());
      if (!confirmed || this.session()?.attempt.attemptId !== session.attempt.attemptId) return;
    }
    this.finishBusy.set(true);
    this.finishError.set(null);
    try {
      const result = await this.quiz.completeAttempt();
      if (result === 'still-in-progress') {
        this.finishUncertain.set(false);
        this.finishError.set('El servidor confirma que el intento sigue activo. Revisa el guardado y vuelve a finalizar cuando esté listo.');
        return;
      }
      this.finishUncertain.set(false);
      this.quiz.clearCurrent();
      await this.router.navigate(['/results'], { queryParams: { attemptId: session.attempt.attemptId } });
    } catch (error) {
      this.finishUncertain.set(error instanceof Error && error.name === 'AttemptCompletionUncertainError');
      this.finishError.set(error instanceof Error ? error.message : 'No se pudo finalizar el intento.');
    } finally {
      this.finishBusy.set(false);
    }
  }

  async canLeave(): Promise<boolean> {
    const session: ApiQuizSession | null = this.session();
    if (!session) return true;
    return this.actions.confirmLeaveRemote(session.attempt.mode);
  }

  exit(): void { void this.router.navigate(['/']); }

  async discard(): Promise<void> {
    const session = this.session();
    if (!session || session.attempt.status !== 'IN_PROGRESS' || this.cancelBusy() || this.finishBusy()) return;
    if (!await this.actions.confirmRemoteDiscard(session.attempt.mode)) return;
    if (this.session()?.attempt.attemptId !== session.attempt.attemptId) return;
    this.cancelBusy.set(true);
    this.cancelError.set(null);
    try {
      const status = await this.quiz.cancelAttempt(session.attempt.attemptId);
      if (status === 'CANCELLED') {
        await this.router.navigate(['/'], { state: { message: 'Intento descartado. Ya puedes iniciar otra práctica o examen.' } });
      } else {
        this.quiz.clearCurrent();
        await this.router.navigate(['/results'], { queryParams: { attemptId: session.attempt.attemptId } });
      }
    } catch (error) {
      this.cancelError.set(error instanceof Error ? error.message : 'No se pudo descartar el intento. El progreso se conserva; puedes reintentar.');
    } finally {
      this.cancelBusy.set(false);
    }
  }

  openCompletedResult(): void {
    const attemptId = this.session()?.attempt.attemptId;
    if (!attemptId) return;
    this.quiz.clearCurrent();
    void this.router.navigate(['/results'], { queryParams: { attemptId } });
  }
}
